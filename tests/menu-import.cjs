const {test}=require("node:test"), assert=require("node:assert/strict");
const {parseMenuText,parseMenuLines,mergeDraftRows,toppingVariants}=require("../.sites-runtime/tests/menu-parser.js");
const {linesFromTSV,columnCrops}=require("../.sites-runtime/tests/menu-ocr.js");
const {seedState}=require("../.sites-runtime/tests/model.js");
const {applyMutation}=require("../.sites-runtime/tests/mutations.js");
test("price formats: full digits, spaced VND, decimal thousands and size columns",()=>{
  for(const [text,expected] of [["Trà đào 35000",35000],["Trà đào 35 000đ",35000],["Trà đào 35,5k",35500],["Trà đào 35.000",35000]]){
    assert.equal(parseMenuText(text)[0].variants[0].price,expected,text);
  }
  const r=parseMenuText("TRÀ SỮA\nSIZE M / L\nTrà sữa 3Q 35 42")[0];
  assert.equal(r.name,"Trà sữa 3Q");
  assert.deepEqual(r.variants,[{name:"M",price:35000},{name:"L",price:42000}]);
});
test("OCR numeric correction is flagged and never changes the name",()=>{
  const r=parseMenuText("Oolong 3O.OOOđ")[0];
  assert.equal(r.name,"Oolong");assert.equal(r.variants[0].price,30000);
  assert.equal(r.needsReview,true);assert.equal(r.confirmed,false);
});
test("low confidence prices require review",()=>{
  const r=parseMenuLines([{text:"Trà đào 45k",confidence:49}]).rows[0];
  assert.equal(r.needsReview,true);assert.equal(r.confirmed,false);
});
test("names followed by a price line are paired while unmatched lines stay visible",()=>{
  const result=parseMenuLines([{text:"Cà phê sữa đá"},{text:"35.000đ"},{text:"Trà không rõ giá"},{text:"TOPPING"},{text:"Pudding 8k"}]);
  assert.deepEqual(result.rows.map(r=>[r.name,r.variants[0].price]),[["Cà phê sữa đá",35000],["Pudding",8000]]);
  assert.deepEqual(result.unparsed,["Trà không rõ giá"]);
});
test("separate topping section ends at the next drink category",()=>{
  const r=parseMenuText("TRÀ SỮA\nÔ long 35k\nTOPPINGS\nTrân châu +5k\nPudding 8.000đ\nCÀ PHÊ\nBạc xỉu 39k");
  assert.deepEqual(r.map(r=>r.category),["Trà sữa","Topping","Topping","Cà phê"]);
  assert.deepEqual(toppingVariants(r),[{name:"Trân châu",price:5000},{name:"Pudding",price:8000}]);
});
test("common topping price and topping-only crop work without inventing missing prices",()=>{
  const r=parseMenuText("TOPPING (THÊM) +5K\nTrân châu\nThạch dừa\nMATCHA\nMatcha latte 45k");
  assert.equal(r.length,3);assert.equal(r[0].variants[0].price,5000);assert.equal(r[1].category,"Topping");assert.equal(r[2].category,"Matcha");
  assert.equal(parseMenuText("Kem cheese 10k",{toppingOnly:true})[0].category,"Topping");
  assert.equal(parseMenuText("Pudding",{toppingOnly:true}).length,0);
});
test("page/column boundaries reset topping category and shared price",()=>{
  const r=parseMenuText("TOPPING 5k\nTrân châu\n\f\nTrà đào 35k");
  assert.equal(r[1].category,"Trà trái cây");
});
test("rescanning does not overwrite manual price or existing toppings",()=>{
  const old=parseMenuText("Trà đào 35k");old[0].toppings=[{name:"Trân châu",price:5000}];
  const merged=mergeDraftRows(old,parseMenuText("Trà đào 45k\nMatcha latte 49k"));
  assert.equal(merged.length,2);assert.equal(merged[0].variants[0].price,35000);assert.equal(merged[0].needsReview,true);
  assert.deepEqual(merged[0].toppings,old[0].toppings);assert.equal(old[0].needsReview,false);
  assert.equal(mergeDraftRows(old,parseMenuText("Trà đào 35k")).length,1);
});
function tsv(words){return "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n"+words.map(([text,x,y,width=70,confidence=95],i)=>[5,1,i+1,1,1,1,x,y,width,30,confidence,text].join("\t")).join("\n");}
test("spatial OCR rejoins price blocks and reads two columns independently",()=>{
  const words=[["TRÀ",20,10],["SỮA",100,10],["TOPPING",600,10,120],["Ô",20,80,25],["long",55,80],["35k",330,80],["Pudding",600,80,130],["8k",900,80],["Trà",20,150,50],["đào",80,150],["42k",330,150],["Thạch",600,150],["dừa",680,150],["5k",900,150]];
  const r=parseMenuLines(linesFromTSV(tsv(words))).rows;
  assert.deepEqual(r.map(r=>[r.name,r.category,r.variants[0].price]),[["Ô long","Trà sữa",35000],["Trà đào","Trà sữa",42000],["Pudding","Topping",8000],["Thạch dừa","Topping",5000]]);
});
test("price confidence is retained even if name was read confidently",()=>{
  const lines=linesFromTSV(tsv([["Trà",20,10],["đào",100,10],["35k",330,10,70,41]]));
  assert.equal(parseMenuLines(lines).rows[0].needsReview,true);
});
test("column crops stay within the selected image region",()=>{
  const crops=columnCrops({x:.1,y:.2,width:.6,height:.7},3);
  assert.equal(crops.length,3);assert.ok(Math.abs(crops[2].x+crops[2].width-.7)<1e-10);
  assert.ok(crops.every(c=>c.y===.2&&c.height===.7));
});
test("unapplied topping catalog persists without creating drink items",()=>{
  const s=seedState("owner"),shop={...s.shops[0],toppingMenu:[{name:"Pudding",price:8000}]};
  const before=structuredClone(shop.items[0].toppings);
  applyMutation(s,"owner",{action:"saveShop",shop});
  assert.deepEqual(s.shops[0].toppingMenu,[{name:"Pudding",price:8000}]);
  assert.equal(s.shops[0].items.length,8);assert.deepEqual(s.shops[0].items[0].toppings,before);
  assert.ok(!s.shops[0].items.some(i=>i.name==="Pudding"));
  const legacy={...s.shops[0]};delete legacy.toppingMenu;
  applyMutation(s,"owner",{action:"saveShop",shop:legacy});assert.equal(s.shops[0].toppingMenu.length,1);
});
test("server rejects invalid catalog prices and guest catalog writes",()=>{
  for(const toppingMenu of [[{name:"Pudding",price:-1}],[{name:"Pudding",price:NaN}],[{name:"Pudding",price:5000},{name:"Pudding",price:8000}]]){
    const s=seedState("owner");assert.throws(()=>applyMutation(s,"owner",{action:"saveShop",shop:{...s.shops[0],toppingMenu}}));
  }
  const s=seedState("owner");assert.throws(()=>applyMutation(s,"guest",{action:"saveShop",shop:{...s.shops[0],toppingMenu:[]}}),/người quản lý/);
});
test("applied topping price is included exactly once by server",()=>{
  const s=seedState("owner");s.rounds[0].deadline=new Date(Date.now()+3600000).toISOString();
  const shop={...s.shops[0],toppingMenu:[{name:"Pudding",price:8000}]};
  shop.items[0].toppings=shop.toppingMenu;applyMutation(s,"owner",{action:"saveShop",shop});
  applyMutation(s,"guest",{action:"placeOrder",id:"new-order",roundId:s.activeRoundId,name:"An",items:[{drinkId:"sample-0",size:"M",quantity:2,sugar:"Bình thường",ice:"Ít đá",toppings:["Pudding"],note:"",price:1}]});
  assert.equal(s.orders[0].total,86000);
});
