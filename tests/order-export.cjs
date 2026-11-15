const { test } = require('node:test'), assert = require('node:assert/strict');
const { seedState, itemDescription, orderSummary, summaryText, MAX_MENU_IMAGES, BRAND_NAME } = require('../.sites-runtime/tests/model.js');
const { applyMutation } = require('../.sites-runtime/tests/mutations.js');
const { layoutOrderImage, wrapImageText } = require('../.sites-runtime/tests/order-image.js');
const { exportOrderSummary, shopOrderText, billText } = require('../.sites-runtime/tests/order-export.js');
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
const imageText = summary => layoutOrderImage(summary, measure).lines.map(line => line.text).join('\n');
test('shop quantity has its own column and default units never hide meaningful choices', () => {
  const { round, shop, order, item } = fixture();
  item.size = '1 ly';
  const special = { ...item, size: 'XL', ice: 'Ít đá', toppings: ['Pudding'], note: 'Đá riêng' };
  const orders = [order, { ...order, id: 'extra', name: 'Bình', items: [special] }];
  const summary = exportOrderSummary(round, shop, orders, undefined, 'shop');
  const layout = layoutOrderImage(summary, measure);
  const quantities = layout.lines.filter(l => l.align === 'right' && l.text === '2');
  assert.equal(quantities.length, 2);
  for (const line of quantities) assert.ok(layout.lines.some(l => l.y === line.y && l.text === item.name && l.x < line.x));
  for (const text of [imageText(summary), shopOrderText(round, shop, orders), shopOrderText(round, shop, orders, true)]) {
    for (const value of ['APACHE 2', 'An', 'Bình', 'XL', 'Ít đá', 'Pudding', 'Đá riêng']) assert.ok(text.includes(value));
    assert.doesNotMatch(text, /1 ly|Bình thường|\d[\d.]*đ|trạm nước/i);
  }
});

test('team shares only recipient and team totals including discounts, fees and invitations', () => {
  const { state, round, shop, order } = fixture();
  state.orders = [order, { ...order, id: 'o2' }, { ...order, id: 'o3', userId: 'guest:b', name: 'An', paid: true }];
  round.status = 'closed';
  round.payment = { version: 1, status: 'paused', locked: true, finalTotal: 180000, qrImage: '', bankName: '', accountNumber: '', accountHolder: '', note: '' };
  for (const [finalTotal, invited, expected] of [[180000,false,[125000,55000]], [220000,false,[145000,75000]], [180000,true,[0,0]]]) {
    round.payment.finalTotal = finalTotal;
    round.invitation = {active: invited, host: 'Chị Linh', message: '', version: 1, updatedAt: ''};
    const data = publicState(state, { userId: 'owner', signedIn: true, name: 'Admin' });
    const summary = exportOrderSummary(data.rounds[0], shop, data.orders, data.payments[0], 'team');
    assert.deepEqual(summary.sections.map(s => s.total), expected);
    assert.equal(summary.sections[0].rows.length, 2);
    for (const text of [imageText(summary), billText(summary)]) {
      assert.match(text, /Cà phê sữa đá/);
      assert.doesNotMatch(text, /chưa thanh toán|khuyến mãi|phụ phí|điều chỉnh|đơn giá|đã nhận|nội dung chuyển/i);
      assert.equal((text.match(/[\d.]+đ/g) || []).length, 3);
      assert.match(text, new RegExp((invited ? 0 : finalTotal).toLocaleString('vi-VN') + 'đ'));
    }
  }
});
test('image wrapping keeps Vietnamese and long unbroken notes without truncation', () => {
  const text = 'Ít đá, không đường. ' + 'Ớ'.repeat(200) + '\nDòng cuối';
  const lines = wrapImageText(text, 150, measure);
  assert.equal(lines.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
  assert.ok(lines.every(l => measure.measureText(l).width <= 150));
});
test('one long image retains every row, recipient and final note beyond the old height limit', () => {
  const { round, shop, order, item } = fixture();
  const orders = Array.from({length: 250}, (_, n) => ({...order, id: 'o'+n, name: 'Người-'+n+'!', items: [{...item, name: 'Món-'+n+'!', note: 'Ít cay nhé'}]}));
  for (const audience of ['team', 'shop']) {
    const summary = exportOrderSummary(round, shop, orders, undefined, audience);
    const layout = layoutOrderImage(summary, measure);
    const contents = layout.lines.map(l => l.text).join('\n');
    assert.ok(layout.height > 14000);
    assert.ok(layout.lines.every(l => l.y + 40 < layout.height));
    assert.doesNotMatch(contents, /Trang \d|\(tiếp\)/);
    for (let n=0;n<250;n++) {
      assert.ok(contents.includes('Món-'+n+'!'));
      assert.ok(contents.includes('Người-'+n+'!'));
    }
    assert.equal((contents.match(/Ít cay nhé/g) || []).length, 250);
  }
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
