const {test}=require('node:test');
const assert=require('node:assert/strict');
const {seedState,itemKind,itemDescription,quantityLabel}=require('../.sites-runtime/tests/model.js');
const {applyMutation}=require('../.sites-runtime/tests/mutations.js');
const {parseMenuTxt,mergeMenuTxt}=require('../.sites-runtime/tests/menu-txt.js');
const {parseMenuLines,mergeDraftRows}=require('../.sites-runtime/tests/menu-parser.js');
const {exportOrderSummary,shopOrderText}=require('../.sites-runtime/tests/order-export.js');
const {layoutOrderImage}=require('../.sites-runtime/tests/order-image.js');
const photo='11111111-1111-4111-8111-111111111111.jpg';
function fixture(){const s=seedState('owner');s.rounds[0].deadline=new Date(Date.now()+3600000).toISOString();s.shops[0].items.push({id:'food',name:'Bánh tráng trộn',category:'Bánh tráng',kind:'food',image:photo,description:'',variants:[{name:'1 phần',price:20000}],toppings:[{name:'Trứng cút',price:5000}],available:true,art:'food'});return s;}
function order(){return {action:'placeOrder',id:'mixed',roundId:'first-morning',name:'An',items:[{drinkId:'sample-0',size:'M',sugar:'50% đường',ice:'Ít đá',toppings:[],quantity:1},{drinkId:'food',kind:'drink',image:'bad.png',price:1,size:'1 phần',sugar:'Nhiều đường',ice:'Không đá',toppings:['Trứng cút'],quantity:2,note:'Ít cay'}]};}
test('food: old menus infer categories and explicit kind can override names',()=>{
 assert.equal(itemKind({category:'Bánh tráng'}),'food');assert.equal(itemKind({name:'Bánh tráng cuộn'}),'food');assert.equal(itemKind({category:'Bánh ngọt',name:'Matcha'}),'food');assert.equal(itemKind({name:'Bánh kem',kind:'drink'}),'drink');assert.equal(itemKind({category:'Trà sữa',name:'Bánh quy'}),'drink');assert.equal(itemKind({name:'Trà đào'}),'drink');
});
test('food: menu saves image and kind, old clients preserve them, explicit removal clears image',()=>{
 const s=fixture();let shop=structuredClone(s.shops[0]);applyMutation(s,'owner',{action:'saveShop',shop});assert.equal(s.shops[0].items.at(-1).image,photo);assert.equal(s.shops[0].items.at(-1).kind,'food');
 shop=structuredClone(s.shops[0]);delete shop.items.at(-1).image;delete shop.items.at(-1).kind;applyMutation(s,'owner',{action:'saveShop',shop});assert.equal(s.shops[0].items.at(-1).image,photo);assert.equal(s.shops[0].items.at(-1).kind,'food');
 shop=structuredClone(s.shops[0]);shop.items.at(-1).image='';applyMutation(s,'owner',{action:'saveShop',shop});assert.equal(s.shops[0].items.at(-1).image,'');
});
test('food: guests cannot save photos and server rejects unsupported image references or kinds',()=>{
 const s=fixture();assert.throws(()=>applyMutation(s,'guest',{action:'saveShop',shop:s.shops[0]}),/người quản lý/);
 for(const value of ['https://example.com/a.jpg','../a.jpg','data:image/png,test','a.svg',42]){const shop=structuredClone(s.shops[0]);shop.items[0].image=value;assert.throws(()=>applyMutation(s,'owner',{action:'saveShop',shop}));}
 const shop=structuredClone(s.shops[0]);shop.items[0].kind='unknown';assert.throws(()=>applyMutation(s,'owner',{action:'saveShop',shop}),/loại món/);
});
test('food: mixed orders snapshot server kind/photo and price, food omits sugar/ice',()=>{
 const s=fixture();applyMutation(s,'guest',order());const o=s.orders[0],f=o.items[1];assert.equal(o.total,85000);assert.equal(f.price,25000);assert.equal(f.kind,'food');assert.equal(f.image,photo);assert.equal(f.sugar,'');assert.equal(f.ice,'');assert.equal(quantityLabel(o.items),'1 ly · 2 phần');assert.equal(quantityLabel([f]),'2 phần');
 s.shops[0].items.at(-1).image='';s.shops[0].items.at(-1).kind='drink';assert.equal(f.image,photo);assert.equal(f.kind,'food');
 const bad=order();bad.items[0].sugar='';assert.throws(()=>applyMutation(fixture(),'guest',bad),/Tùy chọn/);
});
test('food: shop text and both PNG audiences retain food note, correct counts and no drink fields',()=>{
 const s=fixture(), p=order(); p.items=p.items.slice(1); applyMutation(s,'guest',p);
 const copied=shopOrderText(s.rounds[0],s.shops[0],s.orders);
 assert.match(copied,/SL: 2/); assert.match(copied,/Ít cay/); assert.doesNotMatch(copied,/1 phần|đường|đá|25.000/);
 for(const audience of ['shop','team']){
   const summary=exportOrderSummary(s.rounds[0],s.shops[0],s.orders,undefined,audience);
   const layout=layoutOrderImage(summary,{font:'',measureText:t=>({width:t.length*14})});
   const text=layout.lines.map(l=>l.text).join(' ');
   assert.match(text,/Trứng cút/); assert.match(text,/Ít cay/); assert.doesNotMatch(text,/1 phần|Đường:|Đá:|Size /);
   if(audience==='team')assert.match(text,/50.000đ/);
 }
 const legacy={...s.orders[0].items[0],kind:undefined,sugar:'Không đường',ice:'Không đá'};assert.ok(!itemDescription(legacy).includes('Không đường'));
});
test('food: TXT and OCR retain categories, reimports preserve chosen photo and explicit kind',()=>{
 const parsed=parseMenuTxt('TRAM-NUOC/1\nQUAN: Test\n[Bánh tráng]\nBánh tráng trộn | 1 phần=20000');assert.equal(parsed.ok,true);const row=parsed.rows[0];row.image=photo;row.kind='food';const incoming=parseMenuTxt('TRAM-NUOC/1\nQUAN: Test\n[Bánh tráng]\nBánh tráng trộn | 1 phần=25000');const merged=mergeMenuTxt([row],incoming.rows);assert.equal(merged[0].image,photo);assert.equal(merged[0].kind,'food');assert.equal(merged[0].variants[0].price,25000);
 const ocr=parseMenuLines([{text:'BÁNH TRÁNG'},{text:'Bánh tráng trộn 20k'}]);assert.equal(ocr.rows[0].category,'Bánh tráng');assert.equal(itemKind(ocr.rows[0]),'food');assert.equal(mergeDraftRows([row],ocr.rows)[0].image,photo);
});
