// Optional Windows PNG smoke check. Uses the same @napi-rs/canvas installation as tests/ocr-smoke.cjs.

const fs=require('node:fs'), assert=require('node:assert/strict');
const {createCanvas,GlobalFonts}=require('../.sites-runtime/ocr-check/node_modules/@napi-rs/canvas');
const {seedState,orderSummary,summaryText}=require('../.sites-runtime/tests/model.js');
const {exportOrderSummary}=require('../.sites-runtime/tests/order-export.js');
const {publicState}=require('../.sites-runtime/tests/privacy.js');
const {layoutOrderImages,drawOrderImage}=require('../.sites-runtime/tests/order-image.js');
GlobalFonts.registerFromPath('C:/Windows/Fonts/arial.ttf','Arial');
GlobalFonts.registerFromPath('C:/Windows/Fonts/arialbd.ttf','Arial');
GlobalFonts.registerFromPath('C:/Windows/Fonts/georgia.ttf','Georgia');
const s=seedState(),round={...s.rounds[0],title:'Nước sáng cùng team Vê Rờ',delivery:'2026-10-23T02:30:00.000Z'}, shop={...s.shops[0],name:'1995 Food & Tea'};
const specs=[
 ['Khôi','Trà sữa ô long','L',28000,'Bình thường','Bình thường',[],''],
 ['An','Trà đào','XL',39000,'50% đường','Ít đá',['Pudding'],'Để đá riêng giúp mình'],
 ['Linh','Matcha sữa gấu','L',26000,'Bình thường','Không đá',[],''],
 ['Minh','Trà sữa ô long','L',28000,'Bình thường','Bình thường',[],''],
 ['Vy','Hồng trà đặc biệt','XL',36000,'Không đường','Bình thường',[],''],
 ['Bình','Trà trái cây lục ngọc','L',28000,'Bình thường','Ít đá',[],'']
];
const orders=specs.map(([name,item,size,price,sugar,ice,toppings,note],n)=>({id:'o'+n,roundId:round.id,userId:'guest:'+n,name,total:price*2,paid:false,createdAt:'',items:[{key:'i'+n,drinkId:item,name:item,size,price,sugar,ice,toppings,note,quantity:2,art:'tea'}]}));
const out='.sites-runtime/order-image-check';fs.mkdirSync(out,{recursive:true});
for(const byPerson of [false,true]){
 const canvas=createCanvas(1,1),summary=orderSummary(round,shop,orders,byPerson),pages=layoutOrderImages(summary,canvas.getContext('2d'));
 pages.forEach((page,n)=>{drawOrderImage(canvas,page,n,pages.length);const buf=canvas.toBuffer('image/png');assert.equal(buf.readUInt32BE(16),1080);assert.ok(buf.readUInt32BE(20)<=1600);fs.writeFileSync(out+'/'+(byPerson?'by-person':'grouped')+'-'+(n+1)+'.png',buf);});
 assert.ok(!summaryText(round,shop,orders,byPerson).includes('Bình thường'));
 console.log((byPerson?'by-person':'grouped')+': '+pages.length+' PNG page(s), total '+summary.total+'đ, '+summary.cups+' cups');
}
const canvas=createCanvas(1,1);
const many=Array.from({length:100},(_,n)=>({...orders[n%orders.length],id:'long-'+n,name:'Đồng nghiệp '+n,items:orders[n%orders.length].items.map(i=>({...i,name:i.name+' số '+n,note:'Ghi chú dài: '+('Để đá riêng, đóng nắp kỹ. '.repeat(7))}))}));
const pages=layoutOrderImages(orderSummary(round,shop,many,true),canvas.getContext('2d'));
assert.ok(pages.length>1);
for(const page of pages){assert.ok(page.lines.every(l=>l.y+38<=page.height-60));}
drawOrderImage(canvas,pages.at(-1),pages.length-1,pages.length);fs.writeFileSync(out+'/long-last.png',canvas.toBuffer('image/png'));
console.log('Long order: '+pages.length+' pages, no clipping.');

s.ownerId='admin';s.orders=orders;s.rounds=[round];round.status='closed';
round.payment={version:1,status:'paused',locked:true,finalTotal:330000,qrImage:'',bankName:'',accountNumber:'',accountHolder:'',note:''};
const view=publicState(s,{userId:'admin',signedIn:true,name:'Admin'});
for(const audience of ['shop','team']){
 const canvas=createCanvas(1,1), summary=exportOrderSummary(view.rounds[0],shop,view.orders,view.payments[0],audience), pages=layoutOrderImages(summary,canvas.getContext('2d'));
 for(const [index,page] of pages.entries()){
  drawOrderImage(canvas,page,index,pages.length);fs.writeFileSync(out+'/'+audience+'-'+(index+1)+'.png',canvas.toBuffer('image/png'));
  assert.ok(page.lines.every(l=>l.y+38<=page.height-60));
 }
 const text=pages.flatMap(p=>[...p.header,...p.lines].map(l=>l.text)).join(' ');
 if(audience==='shop'){assert.match(text,/APACHE 2/);assert.ok(!text.includes('trạm nước'));assert.ok(!text.includes('Bình thường'));assert.ok(!/\d[\d.]*đ/.test(text));}
 else {assert.match(text,/330.000đ/);assert.match(text,/Khuyến mãi/);}
 console.log(audience+': '+pages.length+' PNG page(s), verified export.');
}
