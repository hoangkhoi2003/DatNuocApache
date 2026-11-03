const { test } = require('node:test'), assert = require('node:assert/strict');
const { seedState, itemDescription, orderSummary, summaryText, MAX_MENU_IMAGES, BRAND_NAME } = require('../.sites-runtime/tests/model.js');
const { applyMutation } = require('../.sites-runtime/tests/mutations.js');
const { layoutOrderImages, wrapImageText } = require('../.sites-runtime/tests/order-image.js');
const { exportOrderSummary, shopOrderText } = require('../.sites-runtime/tests/order-export.js');
const { publicState } = require('../.sites-runtime/tests/privacy.js');
function fixture() {
  const state = seedState('owner'), round = state.rounds[0], shop = state.shops[0];
  const item = { key: 'i1', drinkId: 'sample-0', name: 'Cà phê sữa đá', size: 'M', sugar: 'Bình thường', ice: 'Bình thường', toppings: [], note: '', quantity: 2, price: 35000, art: 'coffee' };
  const order = { id: 'o1', userId: 'guest:a', name: 'An', roundId: round.id, items: [item], total: 70000, createdAt: '', paid: false };
  return { state, round, shop, item, order };
}
test('copy omits default sugar/ice but keeps actual special choices, topping and notes', () => {
  const { item, round, shop, order } = fixture();
  assert.equal(itemDescription(item), 'Cà phê sữa đá · M');
  item.sugar = 'Không đường'; item.ice = 'Ít đá'; item.toppings = ['Pudding']; item.note = '  Đá riêng  ';
  assert.equal(itemDescription(item), 'Cà phê sữa đá · M · Không đường · Ít đá · + Pudding · Ghi chú: Đá riêng');
  item.sugar = item.ice = 'Bình thường';
  for (const byPerson of [false, true]) {
    const text = summaryText(round, shop, [order], byPerson);
    assert.ok(!text.includes('Bình thường')); assert.ok(!text.includes(' ·  · '));
    assert.match(text, /Pudding/); assert.match(text, /Đá riêng/);
  }
});
test('summary groups only equal configurations and prices and ignores other rounds', () => {
  const { item, round, shop, order } = fixture();
  const more = (id, patch) => ({ ...order, id, name: id, items: [{ ...item, ...patch }], total: (patch.price || item.price) * 2 });
  const orders = [order, more('same', {}), more('sweet', { sugar: '50% đường' }), more('old-price', { price: 30000 }), { ...more('other-round', {}), roundId: 'other' }];
  const s = orderSummary(round, shop, orders);
  assert.equal(s.cups, 8); assert.equal(s.total, 270000); assert.equal(s.sections[0].rows.length, 3);
  assert.equal(s.sections[0].rows[0].quantity, 4); assert.equal(s.sections[0].rows[0].total, 140000);
  assert.ok(!JSON.stringify(s).includes('other-round'));
});
test('structured grouping cannot collide when delimiters appear in item names', () => {
  const { item, round, shop, order } = fixture();
  const a = { ...item, name: 'A · B', size: 'C' }, b = { ...item, name: 'A', size: 'B · C' };
  const s = orderSummary(round, shop, [{ ...order, items: [a, b], total: 140000 }]);
  assert.equal(s.sections[0].rows.length, 2);
});
test('person summary preserves each receipt and prices from order snapshots', () => {
  const { round, shop, order } = fixture();
  shop.items[0].variants[0].price = 990000;
  const s = orderSummary(round, shop, [order, { ...order, id: 'o2' }], true);
  assert.equal(s.sections.length, 2); assert.equal(s.total, 140000); assert.equal(s.sections[0].rows[0].total, 70000);
});
const measure = { font: '', measureText: text => ({ width: Array.from(text).length * 14 }) };
test('shop image and copy contain APACHE 2, quantities and names without prices, website or defaults', () => {
  const {round,shop,order,item}=fixture();
  const orders=[order,{...order,id:'extra',name:'Bình',items:[{...item,sugar:'Không đường',ice:'Ít đá',toppings:['Pudding'],note:'Đá riêng'}]}];
  const summary=exportOrderSummary(round,shop,orders,undefined,'shop');
  const image=layoutOrderImages(summary,measure).flatMap(p=>[...p.header,...p.lines].map(l=>l.text)).join('\n');
  for(const text of [image,shopOrderText(round,shop,orders),shopOrderText(round,shop,orders,true)]) {
    assert.match(text,/APACHE 2/);assert.match(text,/An/);assert.match(text,/Bình/);assert.match(text,/2 × Cà phê sữa đá/);
    assert.match(text,/Không đường/);assert.match(text,/Ít đá/);assert.match(text,/Pudding/);assert.match(text,/Đá riêng/);
    assert.ok(!text.includes(BRAND_NAME));assert.ok(!text.includes('Bình thường'));assert.ok(!/\d[\d.]*đ/.test(text));
  }
});
test('team export reconciles grouped recipients, final discount and invitation receipts', () => {
  const {state,round,shop,order}=fixture();state.orders=[order,{...order,id:'o2'},{...order,id:'o3',userId:'guest:b',name:'An'}];
  round.status='closed';round.payment={version:1,status:'paused',locked:true,finalTotal:180000,qrImage:'',bankName:'',accountNumber:'',accountHolder:'',note:''};
  let data=publicState(state,{userId:'owner',signedIn:true,name:'Admin'}),payment=data.payments[0];
  let summary=exportOrderSummary(data.rounds[0],shop,data.orders,payment,'team');
  assert.equal(summary.sections.length,2);assert.equal(summary.sections.reduce((n,s)=>n+s.total,0),180000);
  assert.equal(summary.sections[0].rows.length,2);assert.match(summary.sections[0].rows[0].description,/Đường: Bình thường/);
  assert.match(summary.sections[0].details.join(' '),/Khuyến mãi: −15.000đ/);
  state.orders[0].paid=state.orders[1].paid=true;
  round.invitation={active:true,host:'Chị Linh',message:'Mời cả team',version:1,updatedAt:''};
  data=publicState(state,{userId:'owner',signedIn:true,name:'Admin'});payment=data.payments[0];
  summary=exportOrderSummary(data.rounds[0],shop,data.orders,payment,'team');
  assert.match(summary.totalLabel,/0đ/);assert.ok(summary.sections.every(s=>s.total===0));
  assert.match(summary.sections[0].details.join(' '),/Đã nhận trước khi mời: 125.000đ/);
  assert.match(summary.intro.join(' '),/Chị Linh/);
  const image=layoutOrderImages(summary,measure).flatMap(p=>[...p.header,...p.lines].map(l=>l.text)).join(' ');
  assert.match(image,/BILL CHI TIẾT CHO TEAM/);assert.match(image,/Khuyến mãi/);assert.match(image,/Đường: Bình thường/);
});
test('image wrapping keeps Vietnamese and long unbroken notes without truncation', () => {
  const text = 'Ít đá, không đường. ' + 'Ớ'.repeat(200) + '\nDòng cuối';
  const lines = wrapImageText(text, 150, measure);
  assert.equal(lines.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
  assert.ok(lines.every(l => measure.measureText(l).width <= 150));
});
test('every continuation page of a long personal bill identifies the recipient', () => {
  const { round,shop,order,item }=fixture();
  order.name='Ngọc Anh';order.items=Array.from({length:25},(_,i)=>({...item,key:'item-'+i,name:'Món riêng '+i,note:'Để đá riêng giúp mình',quantity:1}));
  order.total=25*item.price;
  const summary=exportOrderSummary(round,shop,[order],undefined,'team');
  const pages=layoutOrderImages(summary,measure);
  assert.ok(pages.length>1);
  for (const page of pages.slice(1)) assert.equal(page.lines[0].text,'Ngọc Anh (tiếp)');
  const text=pages.flatMap(p=>p.lines.map(l=>l.text)).join(' ');
  for(let i=0;i<25;i++) assert.ok(text.includes('Món riêng '+i));
  for(const page of pages) assert.ok(page.lines.every(l=>l.y+38<=page.height-60));
});
test('long image summaries paginate without losing rows or cutting footer/content', () => {
  const { round, shop, order, item } = fixture();
  const orders = Array.from({ length: 90 }, (_, n) => ({ ...order, id: 'o' + n, name: 'Người ' + n, items: [{ ...item, name: 'Món riêng ' + n, note: 'Giữ nguyên ghi chú ' + 'dài '.repeat(50) }] }));
  for (const byPerson of [false, true]) {
    const summary = orderSummary(round, shop, orders, byPerson), pages = layoutOrderImages(summary, measure);
    assert.ok(pages.length > 1);
    const text = pages.flatMap(p => p.lines.map(l => l.text)).join(' ');
    for (let n = 0; n < 90; n++) assert.ok(text.includes('Món riêng ' + n));
    assert.equal((text.match(/Giữ nguyên/g) || []).length, 90);
    for (const page of pages) {
      assert.ok(page.height <= 1600 && page.width === 1080);
      assert.ok(page.lines.every(l => l.y >= page.bodyTop && l.y + 38 <= page.height - 60));
      assert.ok(page.header.some(l => l.text === BRAND_NAME));
      assert.ok(page.lines.every(l => !l.text.includes('Bình thường')));
    }
  }
});
test('a huge grouped recipient list splits across pages without dropping any recipient', () => {
  const { round, shop, order } = fixture();
  const orders = Array.from({ length: 600 }, (_, n) => ({ ...order, id: 'o' + n, name: 'Người-' + n }));
  orders.unshift({ ...order, id: 'first', items: order.items.map(i => ({ ...i, drinkId: 'another', name: 'Món mở đầu' })) });
  const pages = layoutOrderImages(orderSummary(round, shop, orders), measure);
  assert.ok(pages.length > 1);
  assert.ok(pages.every(p => p.lines.every(l => l.y + 38 <= p.height - 60)));
  const text = pages.flatMap(p => p.lines.map(l => l.text)).join(' ');
  for (let n = 0; n < 600; n++) assert.ok(text.includes('Người-' + n + ' (2)'));
});
const imageIds = count => Array.from({ length: count }, (_, n) => n.toString(16).padStart(8, '0') + '-aaaa-bbbb-cccc-0123456789ab.jpg');
test('admin can manage twenty menu images without changing drinks, shop cover or orders', () => {
  const { state, shop, order } = fixture(); state.orders = [order]; shop.coverImage = imageIds(1)[0];
  const oldItems = structuredClone(shop.items), oldOrders = structuredClone(state.orders);
  applyMutation(state, 'owner', { action: 'setMenuImages', shopId: shop.id, images: imageIds(MAX_MENU_IMAGES), expectedImages: [] });
  assert.equal(shop.images.length, 20); assert.deepEqual(shop.items, oldItems); assert.deepEqual(state.orders, oldOrders); assert.equal(shop.coverImage, imageIds(1)[0]);
  applyMutation(state, 'owner', { action: 'setMenuImages', shopId: shop.id, images: [], expectedImages: imageIds(20) }); assert.deepEqual(shop.images, []);
  applyMutation(state, 'owner', { action: 'saveShop', shop: { ...shop, images: imageIds(20) } }); assert.equal(state.shops[0].images.length, 20);
});
test('gallery rejects stale updates, guest writes, invalid references, duplicates and excess images', () => {
  for (const images of [imageIds(21), ['../a.jpg'], ['a.svg'], [imageIds(1)[0], imageIds(1)[0]], 'not-array']) {
    const { state, shop } = fixture();
    assert.throws(() => applyMutation(state, 'owner', { action: 'setMenuImages', shopId: shop.id, images, expectedImages: [] }));
    assert.deepEqual(shop.images, []);
  }
  const { state, shop } = fixture();
  assert.throws(() => applyMutation(state, 'guest', { action: 'setMenuImages', shopId: shop.id, images: [], expectedImages: [] }), /người quản lý/);
  shop.images = imageIds(1);
  assert.throws(() => applyMutation(state, 'owner', { action: 'setMenuImages', shopId: shop.id, images: [], expectedImages: [] }), /vừa được cập nhật/);
  assert.deepEqual(shop.images, imageIds(1));
  shop.archived = true;
  assert.throws(() => applyMutation(state, 'owner', { action: 'setMenuImages', shopId: shop.id, images: [], expectedImages: imageIds(1) }), /Không tìm thấy/);
});
