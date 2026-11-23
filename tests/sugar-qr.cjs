const {test} = require("node:test");
const assert = require("node:assert/strict");
const {seedState, canAdjustSugar, sugarSettingsRevision} = require("../.sites-runtime/tests/model.js");
const {applyMutation} = require("../.sites-runtime/tests/mutations.js");
const {exportOrderSummary} = require("../.sites-runtime/tests/order-export.js");
const {mergeMenuTxt} = require("../.sites-runtime/tests/menu-txt.js");

function fixture() {
  const state = seedState("owner");
  const shop = state.shops[0], round = state.rounds[0];
  round.deadline = new Date(Date.now() + 3600000).toISOString();
  return {state, shop, round, drink:shop.items[0]};
}
function settings(shop, patch = {}) {
  return {action:"setSugarOptions", shopId:shop.id, sugarAdjustable:false, expectedSettings:sugarSettingsRevision(shop), ...patch};
}
function order(round, drink, sugar) {
  return {action:"placeOrder", id:crypto.randomUUID(), roundId:round.id, name:"Người thử", items:[
    {drinkId:drink.id, size:drink.variants[0].name, sugar, ice:"Ít đá", quantity:1, toppings:[]},
  ]};
}
test("fixed sugar shops accept default legacy carts, reject stale custom choices and keep ice", () => {
  const {state, shop, round, drink} = fixture();
  assert.equal(canAdjustSugar(drink, shop), true);
  applyMutation(state,"owner",settings(shop));
  assert.equal(canAdjustSugar(drink, shop), false);
  for (const sugar of ["", "Bình thường", undefined]) {
    applyMutation(state,"guest",order(round,drink,sugar));
    const item = state.orders.at(-1).items[0];
    assert.equal(item.sugar,""); assert.equal(item.ice,"Ít đá");
  }
  const before = structuredClone(state);
  assert.throws(() => applyMutation(state,"guest",order(round,drink,"50% đường")), /cố định/);
  assert.deepEqual(state,before);
  applyMutation(state,"owner",settings(shop,{drinkId:drink.id,sugarAdjustable:true}));
  applyMutation(state,"guest",order(round,drink,"50% đường"));
  assert.equal(state.orders.at(-1).items[0].sugar,"50% đường");
});
test("sugar setting permissions and stale writes are enforced without changing old orders", () => {
  const {state, shop, round, drink} = fixture();
  applyMutation(state,"guest",order(round,drink,"Không đường"));
  const orders = structuredClone(state.orders), change = settings(shop);
  assert.throws(() => applyMutation(state,"guest",change), /người quản lý/);
  for (const sugarAdjustable of ["false", null, 0]) {
    assert.throws(() => applyMutation(state,"owner",settings(shop,{sugarAdjustable})), /hợp lệ/);
  }
  applyMutation(state,"owner",change);
  assert.deepEqual(state.orders,orders);
  assert.throws(() => applyMutation(state,"owner",change), /vừa thay đổi/);
});
test("TXT reimport and saving a menu preserve shop defaults and item overrides", () => {
  const {state, shop, drink} = fixture();
  applyMutation(state,"owner",settings(shop));
  applyMutation(state,"owner",settings(shop,{drinkId:drink.id,sugarAdjustable:true}));
  const current = {...drink, selected:true, source:"", review:""};
  const incoming = {...current, sugarAdjustable:undefined, variants:[{name:"L",price:45000}]};
  const merged = mergeMenuTxt([current],[incoming]);
  assert.equal(merged[0].sugarAdjustable,true);
  const {sugarAdjustable, ...oldShopClient} = shop;
  applyMutation(state,"owner",{action:"saveShop",shop:{...oldShopClient,items:shop.items.map(({sugarAdjustable,...item})=>item)}});
  const saved = state.shops[0];
  assert.equal(saved.sugarAdjustable,false); assert.equal(saved.items[0].sugarAdjustable,true);
  assert.equal(canAdjustSugar({...saved.items[1],id:"new"},saved),false);
});
test("QR belongs only to the open team bill, never shop, invitation or a different round", () => {
  const {state,shop,round,drink} = fixture();
  applyMutation(state,"guest",order(round,drink,"Bình thường"));
  const payment = {roundId:round.id,version:1,status:"open",qrImage:"aaaa-bbbb.png",bankName:"Test",accountHolder:"Test",
    accountNumber:"123",recipients:[{name:"An",amount:35000,orderIds:[state.orders[0].id]}]};
  const summary = exportOrderSummary(round,shop,state.orders,payment,"team");
  assert.equal(summary.paymentQr.url,"/api/payment-qr/aaaa-bbbb.png?v=1");
  for (const patch of [{status:"paused"},{status:"draft"},{qrImage:""},{roundId:"else"},{version:0},
    {recipients:[{...payment.recipients[0],amount:0}]}]) {
    assert.equal(exportOrderSummary(round,shop,state.orders,{...payment,...patch},"team").paymentQr,undefined);
  }
  assert.equal(exportOrderSummary(round,shop,state.orders,payment,"shop").paymentQr,undefined);
  round.invitation = {active:true,host:"Host",message:""};
  const invited = exportOrderSummary(round,shop,state.orders,payment,"team");
  assert.equal(invited.paymentQr,undefined); assert.equal(invited.sections[0].total,0);
});
