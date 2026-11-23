const {test}=require('node:test');
const assert=require('node:assert/strict');
const {seedState}=require('../.sites-runtime/tests/model.js');
const {paymentRecipients,previewRecipients,canViewPaymentQr,paymentText}=require('../.sites-runtime/tests/payments.js');
const {applyMutation}=require('../.sites-runtime/tests/mutations.js');
const {publicState}=require('../.sites-runtime/tests/privacy.js');
const qr='aabbccdd-1234-5678-abcd-123456789abc.png';
function fixture(totals=[30000,40000,50000]) {
  const s=seedState('admin');s.rounds[0].status='closed';
  s.orders=totals.map((total,i)=>({id:'order-'+i,userId:'guest-'+i,roundId:s.rounds[0].id,name:['An','Bình','Chi'][i]||'Khách '+i,items:[],total,createdAt:new Date().toISOString(),paid:false}));
  return s;
}
function mutate(s,action,extra={},user='admin') {return applyMutation(s,user,{action,roundId:s.rounds[0].id,version:s.rounds[0].payment?.version||0,...extra});}
function save(s,total=90000,extra={}) {return mutate(s,'savePayment',{finalTotal:total,qrImage:qr,bankName:'Test Bank',accountNumber:'123456',accountHolder:'Admin',note:'Chuyển trước 11h',...extra});}
function open(s,total=90000) {save(s,total,{open:true});return s;}
const viewer=userId=>({userId,signedIn:userId==='admin',name:''});
function invite(s,extra={},user='admin') {return mutate(s,'setInvitation',{invitationVersion:s.rounds[0].invitation?.version||0,active:true,host:'Chị Linh',message:'Mời team một ly ngon!',...extra},user);}

test('discount is equal per recipient, totals sum exactly',()=>{
  const s=fixture();save(s);const r=paymentRecipients(s.rounds[0],s.orders);
  assert.deepEqual(r.map(x=>x.discount),[10000,10000,10000]);assert.deepEqual(r.map(x=>x.amount),[20000,30000,40000]);
  assert.equal(r.reduce((n,x)=>n+x.amount,0),90000);assert.deepEqual(s.orders.map(o=>o.total),[30000,40000,50000]);
});
test('whole đồng rounding is stable across original order permutations',()=>{
  const s=fixture([10000,10000,10000]);const a=paymentRecipients(s.rounds[0],s.orders,29998),b=paymentRecipients(s.rounds[0],[...s.orders].reverse(),29998);
  assert.deepEqual(a,b);assert.deepEqual(a.map(r=>r.discount),[1,1,0]);
});
test('large discount caps at zero and redistributes leftover without negative bills',()=>{
  const s=fixture([5000,45000,50000]);const r=paymentRecipients(s.rounds[0],s.orders,10000);
  assert.deepEqual(r.map(x=>x.amount),[0,2500,7500]);assert.equal(r.reduce((n,x)=>n+x.discount,0),90000);
});
test('zero bill and additional delivery fees both reconcile',()=>{
  const s=fixture();assert.deepEqual(paymentRecipients(s.rounds[0],s.orders,0).map(r=>r.amount),[0,0,0]);
  const fees=paymentRecipients(s.rounds[0],s.orders,120002);assert.deepEqual(fees.map(r=>r.surcharge),[1,1,0]);assert.equal(fees.reduce((n,r)=>n+r.amount,0),120002);
  assert.deepEqual(paymentRecipients(fixture([0,0]).rounds[0],fixture([0,0]).orders,0).map(r=>r.amount),[0,0]);
});
test('same recipient on same device receives only one discount across multiple orders',()=>{
  const s=fixture();s.orders[1].userId=s.orders[0].userId;s.orders[1].name='  AN  ';
  const r=paymentRecipients(s.rounds[0],s.orders,90000);assert.equal(r.length,2);assert.equal(r[0].subtotal,70000);assert.equal(r[0].discount,15000);assert.equal(r[0].orderIds.length,2);
});
test('different devices or distinct accented names never merge',()=>{
  const s=fixture();s.orders[1].name='An';assert.equal(paymentRecipients(s.rounds[0],s.orders).length,3);
  s.orders[1].userId=s.orders[0].userId;s.orders[0].name='Hoa';s.orders[1].name='Hòa';assert.equal(paymentRecipients(s.rounds[0],s.orders).length,3);
});
test('admin preview uses opaque pre-grouped recipients, preserving duplicate names',()=>{
  const s=fixture();s.orders[1].name=s.orders[0].name;
  const view=publicState(s,viewer('admin')).payments[0];const r=previewRecipients(view.recipients,90000);
  assert.equal(r.length,3);assert.deepEqual(r.map(x=>x.discount),[10000,10000,10000]);
});
test('invalid bill amounts and empty or unclosed rounds are rejected',()=>{
  for(const amount of [-1,0.5,NaN,Infinity,1000000001,'90000',null]) assert.throws(()=>save(fixture(),amount),/Tổng bill/);
  const s=fixture();s.rounds[0].status='open';assert.throws(()=>save(s),/chốt đợt/);
  assert.throws(()=>save(fixture([])),/chưa có đơn/);
});
test('every settings and receipt action requires admin identity',()=>{
  for(const action of ['savePayment','setPaymentStatus','markRecipientPaid']) assert.throws(()=>mutate(fixture(),action,{},'guest-0'),/người quản lý/);
});
test('draft hides QR, bank account, team amount and recipients from guests',()=>{
  const s=fixture();save(s);const view=publicState(s,viewer('guest-0'));
  assert.equal(view.payments.length,0);assert.equal(view.rounds[0].payment,undefined);
  for(const secret of [qr,'Test Bank','123456','Chuyển trước 11h','Bình']) assert.ok(!JSON.stringify(view).includes(secret));
  assert.equal(canViewPaymentQr(s,'guest-0',qr),false);assert.equal(canViewPaymentQr(s,'admin',qr),true);
});
test('opening requires QR for positive bill and locks saved amount atomically',()=>{
  const s=fixture();assert.throws(()=>save(s,90000,{qrImage:'',open:true}),/QR/);assert.equal(s.rounds[0].payment,undefined);
  save(s,90000,{open:true});assert.equal(s.rounds[0].payment.status,'open');assert.equal(s.rounds[0].payment.locked,true);
  const zero=fixture();save(zero,0,{open:true,qrImage:''});assert.equal(zero.rounds[0].payment.status,'open');
});
test('guest gets correct share computed with team totals, but only own receipts',()=>{
  const s=open(fixture());const p=publicState(s,viewer('guest-0')).payments[0];
  assert.equal(p.recipients.length,1);assert.equal(p.recipients[0].amount,20000);assert.equal(p.finalTotal,undefined);assert.equal(p.subtotal,undefined);assert.equal(p.people,undefined);
  assert.equal(p.qrImage,qr);assert.ok(!JSON.stringify(p).includes('guest-'));assert.equal(canViewPaymentQr(s,'guest-0',qr),true);assert.equal(canViewPaymentQr(s,'stranger',qr),false);
  assert.equal(publicState(s,viewer('stranger')).payments.length,0);
});
test('reporting transfer never confirms money, and cannot target another person',()=>{
  const s=open(fixture());assert.throws(()=>mutate(s,'reportPayment',{recipientId:'order-1'},'guest-0'),/của mình/);
  mutate(s,'reportPayment',{recipientId:'order-0'},'guest-0');assert.equal(s.orders[0].paid,false);assert.ok(s.orders[0].paymentReportedAt);
  const stamp=s.orders[0].paymentReportedAt;mutate(s,'reportPayment',{recipientId:'order-0'},'guest-0');assert.equal(s.orders[0].paymentReportedAt,stamp);
});
test('admin confirms a grouped person together, and can undo confirmation',()=>{
  const s=fixture();s.orders[1].userId=s.orders[0].userId;s.orders[1].name=s.orders[0].name;open(s);
  mutate(s,'reportPayment',{recipientId:'order-0'},'guest-0');assert.ok(s.orders[0].paymentReportedAt && s.orders[1].paymentReportedAt);
  mutate(s,'markRecipientPaid',{recipientId:'order-0',paid:true});assert.deepEqual(s.orders.map(o=>o.paid),[true,true,false]);
  mutate(s,'markRecipientPaid',{recipientId:'order-0',paid:false});assert.ok(s.orders.every(o=>!o.paid));
});
test('paused payments hide QR and reject reports, retain receipts and permit reconciliation',()=>{
  const s=open(fixture());mutate(s,'reportPayment',{recipientId:'order-0'},'guest-0');mutate(s,'setPaymentStatus',{status:'paused'});
  const p=publicState(s,viewer('guest-0')).payments[0];assert.equal(p.qrImage,'');assert.equal(p.accountNumber,'');assert.equal(p.recipients[0].amount,20000);
  assert.equal(canViewPaymentQr(s,'guest-0',qr),false);assert.throws(()=>mutate(s,'reportPayment',{recipientId:'order-0'},'guest-0'),/tạm đóng/);
  mutate(s,'markRecipientPaid',{recipientId:'order-0',paid:true});assert.equal(s.orders[0].paid,true);
});
test('published amount cannot change, QR can be replaced while paused without losing claims',()=>{
  const s=open(fixture());mutate(s,'reportPayment',{recipientId:'order-0'},'guest-0');mutate(s,'setPaymentStatus',{status:'paused'});
  assert.throws(()=>save(s,80000),/giữ nguyên số tiền/);save(s,90000,{qrImage:'bbccdd.png',open:true});assert.equal(s.rounds[0].payment.qrImage,'bbccdd.png');assert.ok(s.orders[0].paymentReportedAt);
  assert.equal(canViewPaymentQr(s,'guest-0',qr),false);
});
test('stale settings or reports are rejected after pause and reopen',()=>{
  const s=open(fixture()),version=s.rounds[0].payment.version;mutate(s,'setPaymentStatus',{status:'paused'});mutate(s,'setPaymentStatus',{status:'open'});
  assert.throws(()=>mutate(s,'reportPayment',{recipientId:'order-0',version},'guest-0'),/vừa được cập nhật/);
  assert.throws(()=>mutate(s,'savePayment',{version,finalTotal:90000,qrImage:qr}),/vừa được cập nhật/);
});
test('legacy paid receipts block recalculation; per-order toggle cannot bypass person settlement',()=>{
  const s=fixture();s.orders[0].paid=true;assert.throws(()=>save(s),/giá cũ/);s.orders[0].paid=false;save(s);
  assert.throws(()=>mutate(s,'markPaid',{orderId:'order-0',paid:true}),/theo người/);
  assert.throws(()=>mutate(s,'markRecipientPaid',{recipientId:'order-0',paid:true}),/Mở thanh toán/);
});
test('zero due does not ask user to report a transfer',()=>{
  const s=open(fixture(),0);assert.throws(()=>mutate(s,'reportPayment',{recipientId:'order-0'},'guest-0'),/không cần chuyển/);
});
test('payment copy reflects original amount, promotion and final amounts',()=>{
  const s=open(fixture());const text=paymentText(s.rounds[0],paymentRecipients(s.rounds[0],s.orders));
  assert.match(text,/Tiền món: 120.000đ/);assert.match(text,/Khuyến mãi: −30.000đ/);assert.match(text,/Tổng cuối cùng: 90.000đ/);assert.match(text,/An — 20.000đ/);
});
test('unsettled copy is provisional and never asks for a transfer',()=>{
  const s=fixture();const text=paymentText(s.rounds[0],paymentRecipients(s.rounds[0],s.orders));
  assert.match(text,/BILL TẠM TÍNH/);assert.match(text,/Tổng tạm tính: 120.000đ/);
  assert.match(text,/Chưa cần chuyển tiền/);assert.doesNotMatch(text,/Tổng cuối cùng|Nội dung chuyển:/);
});
test('public copy uses payment state and suppresses transfer references while paused',()=>{
  const s=open(fixture());let view=publicState(s,viewer('admin')),p=view.payments[0];
  let text=paymentText(view.rounds[0],p.recipients,{provisional:!p.version,collectionOpen:p.status==='open'});
  assert.match(text,/Tổng cuối cùng: 90.000đ/);assert.doesNotMatch(text,/Nội dung chuyển:/);
  mutate(s,'setPaymentStatus',{status:'paused'});view=publicState(s,viewer('admin'));p=view.payments[0];
  text=paymentText(view.rounds[0],p.recipients,{provisional:!p.version,collectionOpen:p.status==='open'});
  assert.match(text,/Tổng cuối cùng: 90.000đ/);assert.match(text,/Thanh toán chưa mở/);assert.doesNotMatch(text,/Nội dung chuyển:/);
});
test('unsaved preview stays provisional even when an older bill is open',()=>{
  const s=open(fixture()),recipients=previewRecipients(paymentRecipients(s.rounds[0],s.orders),60000);
  const text=paymentText(s.rounds[0],recipients,{provisional:true,collectionOpen:true});
  assert.match(text,/Tổng tạm tính: 60.000đ/);assert.doesNotMatch(text,/Tổng cuối cùng|Nội dung chuyển:/);
});
test('allocation always conserves total and never returns negative amounts across varied bills',()=>{
  for(let i=0;i<180;i++) {
    const amounts=Array.from({length:i%11+1},(_,j)=>(i*37+j*213)%10001),s=fixture(amounts),subtotal=amounts.reduce((a,b)=>a+b,0),target=Math.floor(subtotal*(i%17)/10);
    const r=paymentRecipients(s.rounds[0],s.orders,target);assert.equal(r.reduce((n,x)=>n+x.amount,0),target);assert.ok(r.every(x=>Number.isInteger(x.amount)&&x.amount>=0));
  }
});

test('only admin may announce or remove a host and host name must be valid',()=>{
  assert.throws(()=>invite(fixture(),{},'guest-0'),/người quản lý/);
  for(const host of ['', '   ', 'a'.repeat(81),null]) assert.throws(()=>invite(fixture(),{host}),/chưa hợp lệ/);
  assert.throws(()=>invite(fixture(),{active:'true'}),/hợp lệ/);
  assert.throws(()=>invite(fixture(),{message:'a'.repeat(301)}),/chưa hợp lệ/);
});
test('host may be announced before ordering without closing the ordering round',()=>{
  const s=fixture([]);s.rounds[0].status='open';s.rounds[0].deadline=new Date(Date.now()+3600000).toISOString();invite(s);
  assert.equal(s.rounds[0].status,'open');assert.equal(s.rounds[0].payment,undefined);
  const publicView=publicState(s,viewer('stranger'));assert.equal(publicView.rounds[0].invitation.host,'Chị Linh');assert.equal(publicView.payments.length,0);
  mutate(s,'placeOrder',{id:'later',name:'Bình',items:[{drinkId:'sample-0',size:'M',sugar:'Bình thường',ice:'Bình thường',toppings:[],note:'',quantity:1}]},'guest-0');
  const p=publicState(s,viewer('guest-0')).payments[0];assert.equal(p.recipients[0].subtotal,35000);assert.equal(p.recipients[0].covered,35000);assert.equal(p.recipients[0].amount,0);assert.equal(p.qrImage,'');
});
test('inviting closes open collection, hides banking fields, and preserves prices and prior receipts',()=>{
  const s=open(fixture());mutate(s,'markRecipientPaid',{recipientId:'order-0',paid:true});mutate(s,'reportPayment',{recipientId:'order-1'},'guest-1');
  const before=structuredClone(s.orders), oldVersion=s.rounds[0].payment.version;invite(s);
  assert.deepEqual(s.orders,before);assert.equal(s.rounds[0].payment.finalTotal,90000);assert.equal(s.rounds[0].payment.locked,true);assert.equal(s.rounds[0].payment.status,'paused');assert.equal(s.rounds[0].payment.version,oldVersion+1);
  assert.equal(canViewPaymentQr(s,'guest-0',qr),false);
  const admin=publicState(s,viewer('admin')).payments[0];assert.equal(admin.recipients.reduce((n,r)=>n+r.amount,0),0);assert.equal(admin.recipients[0].receivedAmount,20000);assert.ok(admin.recipients[1].reportedAt);
  const guest=publicState(s,viewer('guest-0')).payments[0];assert.equal(guest.recipients.length,1);assert.equal(guest.recipients[0].receivedAmount,20000);assert.equal(guest.qrImage,'');assert.equal(guest.accountNumber,'');assert.equal(guest.finalTotal,undefined);assert.equal(guest.recipients[0].discount,10000);
});
test('invitation guards payment APIs even if a stale configuration says open',()=>{
  const s=open(fixture());invite(s);s.rounds[0].payment.status='open';
  assert.equal(canViewPaymentQr(s,'guest-0',qr),false);const view=publicState(s,viewer('guest-0')).payments[0];assert.equal(view.status,'paused');assert.equal(view.qrImage,'');
  for(const action of ['savePayment','setPaymentStatus','reportPayment','markRecipientPaid']) assert.throws(()=>mutate(s,action,{recipientId:'order-0',status:'open',paid:true,finalTotal:90000,qrImage:qr},action==='reportPayment'?'guest-0':'admin'),/người mời/);
  assert.throws(()=>mutate(s,'markPaid',{orderId:'order-0',paid:true}),/người mời/);
});
test('legacy partial paid orders are preserved and still shown when someone treats the team',()=>{
  const s=fixture();s.orders[1].name=s.orders[0].name;s.orders[1].userId=s.orders[0].userId;s.orders[0].paid=true;invite(s);
  const p=publicState(s,viewer('admin')).payments[0];assert.equal(p.recipients[0].paid,false);assert.equal(p.recipients[0].receivedAmount,30000);assert.equal(p.recipients[0].amount,0);assert.equal(p.recipients[0].subtotal,70000);
});
test('cancelling a treat restores original dues but never reopens collection automatically',()=>{
  const s=open(fixture());invite(s);invite(s,{active:false});
  assert.equal(s.rounds[0].payment.status,'paused');assert.equal(canViewPaymentQr(s,'guest-0',qr),false);
  const view=publicState(s,viewer('guest-0'));assert.equal(view.payments[0].recipients[0].amount,20000);assert.equal(view.rounds[0].invitation.host,'');assert.equal(view.rounds[0].invitation.version,2);
  mutate(s,'setPaymentStatus',{status:'open',invitationVersion:2});assert.equal(canViewPaymentQr(s,'guest-0',qr),true);
  mutate(s,'reportPayment',{recipientId:'order-0',invitationVersion:2},'guest-0');assert.ok(s.orders[0].paymentReportedAt);
});
test('stale invitation edits and delayed pre-invitation billing requests cannot overwrite newer state',()=>{
  const s=fixture();invite(s);assert.throws(()=>invite(s,{invitationVersion:0,host:'Old host'}),/vừa được cập nhật/);
  invite(s,{active:false});assert.throws(()=>save(s,90000,{open:true}),/mời nước vừa thay đổi/);
  save(s,90000,{open:true,invitationVersion:2});const oldVersion=s.rounds[0].payment.version;mutate(s,'setPaymentStatus',{status:'paused',invitationVersion:2});
  assert.throws(()=>invite(s,{version:oldVersion}),/vừa được cập nhật/);
});
test('inviting a single round does not affect collection or invitations in another round',()=>{
  const s=open(fixture());s.rounds.push({...structuredClone(s.rounds[0]),id:'other-round'});s.orders.push({...structuredClone(s.orders[0]),id:'other-order',roundId:'other-round'});invite(s);
  assert.equal(s.rounds[1].invitation,undefined);assert.equal(s.rounds[1].payment.status,'open');const p=publicState(s,viewer('guest-0')).payments.find(p=>p.roundId==='other-round');assert.ok(p.recipients[0].amount>0);
});
test('copy for an invited round names the host without instructing people to transfer',()=>{
  const s=open(fixture());invite(s);const p=publicState(s,viewer('admin')).payments[0],text=paymentText(s.rounds[0],p.recipients);
  assert.match(text,/Người mời: Chị Linh/);assert.match(text,/Team không cần chuyển tiền/);assert.match(text,/An — Được mời · 0đ/);assert.doesNotMatch(text,/Nội dung chuyển:/);
});
