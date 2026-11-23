// Optional Windows PNG smoke check. Uses the same @napi-rs/canvas installation as tests/ocr-smoke.cjs.

const fs=require('node:fs'), assert=require('node:assert/strict');
const {createCanvas,GlobalFonts}=require(require.resolve('@napi-rs/canvas', {paths: [require('node:path').resolve('.sites-runtime/ocr-check'), __dirname]}));
const {seedState}=require('../.sites-runtime/tests/model.js');
const {exportOrderSummary}=require('../.sites-runtime/tests/order-export.js');
const {publicState}=require('../.sites-runtime/tests/privacy.js');
const {layoutOrderImage,drawImageBand}=require('../.sites-runtime/tests/order-image.js');
GlobalFonts.registerFromPath('C:/Windows/Fonts/arial.ttf','Arial');
GlobalFonts.registerFromPath('C:/Windows/Fonts/arialbd.ttf','Arial');
const {renderBillPng}=require('../.sites-runtime/tests/bill-png.js');
const {loadImage}=require(require.resolve('@napi-rs/canvas',{paths:[require('node:path').resolve('.sites-runtime/ocr-check'),__dirname]}));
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

s.ownerId='admin';s.orders=orders;s.rounds=[round];round.status='closed';
round.payment={version:1,status:'paused',locked:true,finalTotal:330000,qrImage:'',bankName:'',accountNumber:'',accountHolder:'',note:''};
const view=publicState(s,{userId:'admin',signedIn:true,name:'Admin'});
async function verify(audience, long) {
  const canvas=createCanvas(1,1);
  const bill=exportOrderSummary(view.rounds[0],shop,view.orders,view.payments[0],audience);
  if(long) bill.sections=Array.from({length:30},()=>bill.sections).flat();
  const image=layoutOrderImage(bill,canvas.getContext('2d'));
  const blob=await renderBillPng(canvas,image,new AbortController().signal);
  const png=Buffer.from(await blob.arrayBuffer());
  assert.equal(png.readUInt32BE(16),image.width);
  assert.equal(png.readUInt32BE(20),image.height);
  const decoded=await loadImage(png);
  if(long) {
    assert.ok(image.height>14000);
    // Compare the encoded image to a single-canvas reference on both sides
    // of strip boundaries and at the final text line.
    const reference=createCanvas(1,1), expected=drawImageBand(reference,image,0,image.height);
    const sample=createCanvas(image.width,2), ctx=sample.getContext('2d');
    for(const y of [255,511,767,image.lines.at(-1).y+9]){
      ctx.drawImage(decoded,0,y,image.width,2,0,0,image.width,2);
      assert.deepEqual(ctx.getImageData(0,0,image.width,2).data,expected.getImageData(0,y,image.width,2).data);
    }
  } else fs.writeFileSync(out+'/'+audience+'.png',png);
  console.log(audience+' '+image.width+' × '+image.height+' PNG verified');
}
async function verifyQr(path) {
  const qr = await loadImage(path);
  const payment = {...view.payments[0], status:"open", qrImage:"aaaa-bbbb.png", bankName:"QR THỬ NGHIỆM", accountHolder:"KHÔNG CHUYỂN TIỀN"};
  for (const long of [false,true]) {
    const canvas = createCanvas(1,1);
    const summary = exportOrderSummary(view.rounds[0],shop,view.orders,payment,"team");
    if(long) summary.sections = Array.from({length:30},()=>summary.sections).flat();
    assert.throws(()=>layoutOrderImage(summary,canvas.getContext("2d")),/QR/);
    const layout = layoutOrderImage(summary,canvas.getContext("2d"),{source:qr,width:qr.width,height:qr.height});
    const png = Buffer.from(await (await renderBillPng(canvas,layout,new AbortController().signal)).arrayBuffer());
    const decoded = await loadImage(png), box = layout.qr;
    assert.ok(box.y + box.height < layout.height);
    const crop = createCanvas(box.width,box.height);
    crop.getContext("2d").drawImage(decoded,box.x,box.y,box.width,box.height,0,0,box.width,box.height);
    fs.writeFileSync(out+"/qr-crop-"+long+".png",crop.toBuffer("image/png"));
    fs.writeFileSync(out+"/qr-team-"+long+".png",png);
    const reference = createCanvas(box.width,box.height), ctx = reference.getContext("2d");
    ctx.imageSmoothingEnabled = false; ctx.drawImage(qr,0,0,box.width,box.height);
    assert.deepEqual(crop.getContext("2d").getImageData(0,0,box.width,box.height).data,ctx.getImageData(0,0,box.width,box.height).data);
    console.log("QR pixels verified at height "+layout.height);
  }
}
(async()=>{
  await verify('shop',false);await verify('team',false);await verify('team',true);
  if(process.argv[2]) await verifyQr(process.argv[2]);
})().catch(error=>{console.error(error);process.exitCode=1;});
