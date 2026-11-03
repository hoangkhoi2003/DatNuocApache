const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { parseMenuTxt, mergeMenuTxt, MENU_TXT_EXAMPLE, MAX_MENU_TXT_BYTES } = require('../.sites-runtime/tests/menu-txt.js');
const { seedState } = require('../.sites-runtime/tests/model.js');
const { applyMutation } = require('../.sites-runtime/tests/mutations.js');
const { toppingVariants } = require('../.sites-runtime/tests/menu-parser.js');
const wrap = line => 'TRAM-NUOC/1\nQUAN: Quán thử\n[Trà sữa]\n' + line;

test('TXT: UTF-8 BOM, CRLF, exact Vietnamese, size columns and included toppings', () => {
  const r = parseMenuTxt('\uFEFF' + MENU_TXT_EXAMPLE.replace(/\n/g, '\r\n'));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.rows.length, 7);
  assert.equal(r.rows[3].category, "Bánh tráng");
  assert.deepEqual(r.rows[3].variants, [{name:"Phần nhỏ",price:20000},{name:"Phần lớn",price:30000}]);
  assert.deepEqual(r.rows[0].variants, [{ name: 'L', price: 25000 }, { name: 'XL', price: 33000 }]);
  assert.equal(r.rows[0].name, 'Trà sữa truyền thống');
  assert.equal(r.rows[0].description, 'Đã bao gồm topping');
  assert.deepEqual(r.rows[0].toppings, []);
  assert.equal(r.rows[2].category, 'Dừa tươi');
  assert.deepEqual(r.rows[2].variants, [{ name: 'XL', price: 22000 }]);
  assert.deepEqual(toppingVariants(r.rows), [{ name: 'Trân châu đen', price: 6000 }, { name: 'Pudding', price: 6000 }]);
});

test('TXT: invalid amounts never become guessed prices or a partial import', () => {
  for (const price of ['25', '25k', '25.000', '25,000', '25 000', '25OOO', '-25000', '2e4', 'Infinity', '2000001', '025000', '25000đ', '']) {
    const r = parseMenuTxt(wrap('Món hợp lệ | L=25000\nMón lỗi | L=' + price));
    assert.equal(r.ok, false, price); assert.deepEqual(r.rows, [], price);
    assert.ok(r.errors.some(e => e.line === 5), price);
  }
  assert.equal(parseMenuTxt(wrap('Món miễn phí | L=0')).ok, true);
});

test('TXT: rejects duplicate sizes/names, malformed headers, missing sections and unsupported topping notes', () => {
  for (const text of [
    wrap('Trà | L=25000; l=33000'), wrap('Trà | L=25000\ntrà | L=33000'),
    wrap('Trà | L=25000;'), wrap('Trà | 25000'), wrap('Trà | L=25000 | ghi chú | thừa'),
    'QUAN: Test\n[Trà]\nTrà | L=25000', 'TRAM-NUOC/1\n[Trà]\nTrà | L=25000',
    'TRAM-NUOC/1\nQUAN: Test\nTrà | L=25000', wrap('[ ]\nTrà | L=25000'),
    wrap('Trà | L=25000\nQUAN: Quán khác'), wrap('Trà | L=25000\n[TOPPING]\nPudding | 6000 | note')
  ]) { const r = parseMenuTxt(text); assert.equal(r.ok, false, text); assert.equal(r.rows.length, 0); }
});

test('TXT: enforce file, menu, topping and field limits before changing drafts', () => {
  for (const text of [
    '#'.repeat(MAX_MENU_TXT_BYTES + 1),
    wrap(Array.from({ length: 301 }, (_, i) => 'Món ' + i + ' | L=25000').join('\n')),
    wrap('Trà | L=25000\n[TOPPING]\n' + Array.from({ length: 21 }, (_, i) => 'Topping ' + i + ' | 5000').join('\n')),
    wrap('A'.repeat(121) + ' | L=25000'), wrap('Trà | L=25000 | ' + 'A'.repeat(301)),
    wrap('Trà | ' + Array.from({ length: 21 }, (_, i) => 'Size ' + i + '=25000').join(';')),
    'TRAM-NUOC/1\nQUAN: ' + 'A'.repeat(81) + '\n[Trà]\nTrà | L=25000'
  ]) assert.equal(parseMenuTxt(text).ok, false);
});

test('TXT: reimport updates prices/notes, preserves identity, unavailable status, toppings and other drinks', () => {
  const old = parseMenuTxt(wrap('Trà | L=25000 | Cũ\nCà phê | M=30000')).rows;
  old[0].available = false; old[0].toppings = [{ name: 'Pudding', price: 6000 }];
  const before = structuredClone(old);
  const incoming = parseMenuTxt(wrap('Trà | L=28000; XL=36000 | Đã bao gồm topping')).rows;
  const merged = mergeMenuTxt(old, incoming);
  assert.equal(merged.length, 2); assert.equal(merged[0].id, old[0].id);
  assert.equal(merged[0].available, false); assert.deepEqual(merged[0].toppings, old[0].toppings);
  assert.equal(merged[0].variants[0].price, 28000); assert.equal(merged[0].description, 'Đã bao gồm topping');
  assert.deepEqual(old, before); assert.equal(mergeMenuTxt(merged, incoming).length, 2);
});

test('1995 sample: 88 drinks, 17 separate toppings, seven categories, exact distinctive prices', () => {
  const parsed = parseMenuTxt(readFileSync('public/menu-1995.txt', 'utf8'));
  assert.equal(parsed.ok, true, JSON.stringify(parsed.errors));
  const drinks = parsed.rows.filter(r => r.category !== 'Topping');
  assert.equal(drinks.length, 88); assert.equal(new Set(drinks.map(r => r.category)).size, 7);
  assert.equal(toppingVariants(parsed.rows).length, 17);
  const byName = name => parsed.rows.find(r => r.name === name);
  assert.deepEqual(byName('Trà sữa truyền thống đặc biệt 1995').variants, [{ name: 'L', price: 30000 }, { name: 'XL', price: 38000 }]);
  assert.deepEqual(byName('Sữa tươi trân châu đường đen').variants, [{ name: 'L', price: 26000 }, { name: 'XL', price: 34000 }]);
  assert.deepEqual(byName('Dừa đá').variants, [{ name: 'XL', price: 20000 }]);
  assert.match(byName('Trà đào hồng đài').description, /atiso.*trân châu trắng/);
  assert.equal(byName('Matcha sữa gấu').description, 'Không bao gồm topping.');
  assert.equal(byName('Bánh plan sữa cafe (phần 3 cái)').variants[0].price, 21000);
  assert.ok(drinks.every(r => !r.toppings.length));
});

test('downloadable blank template stays valid', () => {
  assert.equal(parseMenuTxt(readFileSync('public/menu-template.txt', 'utf8')).ok, true);
});

test('imported 1995 menu saves and server prices paid toppings exactly once', () => {
  const s = seedState('owner'), parsed = parseMenuTxt(readFileSync('public/menu-1995.txt', 'utf8'));
  const items = parsed.rows.filter(r => r.category !== 'Topping');
  items.find(r => r.name === 'Trà đào').toppings = [{ name: 'Pudding', price: 6000 }];
  applyMutation(s, 'owner', { action: 'saveShop', shop: { name: parsed.name, description: parsed.description, items, images: [], toppingMenu: toppingVariants(parsed.rows) } });
  const shop = s.shops.at(-1), drink = shop.items.find(r => r.name === 'Trà đào');
  s.rounds[0].shopId = shop.id; s.rounds[0].deadline = new Date(Date.now() + 3600000).toISOString();
  applyMutation(s, 'guest', { action: 'placeOrder', id: 'txt-order', name: 'An', roundId: s.activeRoundId, items: [{ drinkId: drink.id, size: 'XL', sugar: 'Bình thường', ice: 'Ít đá', toppings: ['Pudding'], quantity: 2, note: '', price: 1 }] });
  assert.equal(s.orders[0].total, 78000);
});

test('shop photo persists, legacy updates preserve it, explicit empty removes it', () => {
  const s = seedState('owner'), cover = 'f82ad7ae-7163-4a67-973d-f1459c6b413a.jpg';
  applyMutation(s, 'owner', { action: 'saveShop', shop: { ...s.shops[0], coverImage: cover } });
  assert.equal(s.shops[0].coverImage, cover);
  const legacy = { ...s.shops[0] }; delete legacy.coverImage;
  applyMutation(s, 'owner', { action: 'saveShop', shop: legacy }); assert.equal(s.shops[0].coverImage, cover);
  applyMutation(s, 'owner', { action: 'saveShop', shop: { ...s.shops[0], coverImage: '' } }); assert.equal(s.shops[0].coverImage, '');
});

test('shop photo rejects external/script/traversal references and guest writes', () => {
  const s = seedState('owner');
  for (const coverImage of ['https://example.com/a.jpg', 'javascript:alert(1)', '../aaa.jpg', 'aaa.svg', 42, null]) {
    assert.throws(() => applyMutation(s, 'owner', { action: 'saveShop', shop: { ...s.shops[0], coverImage } }));
  }
  assert.throws(() => applyMutation(s, 'guest', { action: 'saveShop', shop: { ...s.shops[0], coverImage: 'aaa.jpg' } }), /người quản lý/);
});
