const { test } = require("node:test");
const assert = require("node:assert/strict");
const { seedState, roundShopIds, roundRevision, ordersForShop, orderSummary } = require("../.sites-runtime/tests/model.js");
const { applyMutation } = require("../.sites-runtime/tests/mutations.js");
const { paymentRecipients } = require("../.sites-runtime/tests/payments.js");
const { exportOrderSummary, shopOrderText } = require("../.sites-runtime/tests/order-export.js");
const { publicState } = require("../.sites-runtime/tests/privacy.js");

const now = Date.now();
const future = hours => new Date(now + hours * 3600000).toISOString();
function fixture() {
  const state = seedState("owner");
  state.rounds[0].deadline = future(1);
  state.rounds[0].delivery = future(2);
  const second = structuredClone(state.shops[0]);
  second.id = "shop-b"; second.name = "Quán B"; second.sample = false;
  second.items[0].name = "Bánh tráng";
  second.items[0].kind = "food";
  second.items[0].variants[0].price = 20000;
  state.shops.push(second);
  return state;
}
function edit(state, overrides = {}) {
  const round = state.rounds[0];
  return { action: "updateRound", roundId: round.id, expectedRound: roundRevision(round),
    shopIds: roundShopIds(round), title: round.title, deadline: future(3), delivery: future(4), ...overrides };
}
function item(shopId = "moc-sample", overrides = {}) {
  return { shopId, drinkId: "sample-0", size: "M", sugar: "Bình thường", ice: "Bình thường",
    toppings: [], quantity: 1, note: "", price: 1, shopName: "Tên giả", ...overrides };
}
function place(state, items, overrides = {}) {
  return applyMutation(state, "guest:a", { action: "placeOrder", id: "order-a", roundId: state.rounds[0].id,
    name: "An", items, ...overrides }, now);
}
function multi(state = fixture()) {
  applyMutation(state, "owner", edit(state, { shopIds: ["moc-sample", "shop-b"] }), now);
  return state;
}

test("new rounds accept multiple shops and old clients can still create single-shop rounds", () => {
  for (const fields of [{ shopIds: ["moc-sample", "shop-b"] }, { shopId: "shop-b" }]) {
    const state = fixture();
    applyMutation(state, "owner", { action: "createRound", title: "Team sáng", deadline: future(1), delivery: future(2), ...fields }, now);
    const round = state.rounds.at(-1);
    assert.deepEqual(roundShopIds(round), fields.shopIds || [fields.shopId]);
    assert.equal(round.status, "open");
    assert.equal(state.activeRoundId, round.id);
  }
});
test("expired current round can extend its deadline without losing orders", () => {
  const state = fixture();
  place(state, [item()]);
  state.rounds[0].deadline = new Date(now - 1000).toISOString();
  const before = structuredClone(state.orders);
  applyMutation(state, "owner", edit(state), now);
  assert.equal(state.rounds[0].deadline, future(3));
  assert.equal(state.rounds.length, 1);
  assert.deepEqual(state.orders, before);
  place(state, [item()], { id: "order-next" });
  assert.equal(state.orders.length, 2);
});
test("adding and reordering shops keeps legacy items attached to the original shop", () => {
  const state = fixture();
  place(state, [item()]);
  delete state.orders[0].items[0].shopId;
  delete state.orders[0].items[0].shopName;
  applyMutation(state, "owner", edit(state, { shopIds: ["shop-b", "moc-sample"] }), now);
  assert.equal(state.rounds[0].shopId, "moc-sample");
  assert.equal(ordersForShop(state.rounds[0], "moc-sample", state.orders).length, 1);
  assert.equal(ordersForShop(state.rounds[0], "shop-b", state.orders).length, 0);
});
test("editing a round requires admin rights and rejects stale form values", () => {
  const state = fixture(), payload = edit(state);
  assert.throws(() => applyMutation(state, "guest:a", payload, now), /người quản lý/);
  applyMutation(state, "owner", { ...payload, title: "Changed" }, now);
  assert.throws(() => applyMutation(state, "owner", payload, now), /vừa được cập nhật/);
  const next = edit(state);
  applyMutation(state, "owner", { action: "setStatus", roundId: state.rounds[0].id, status: "closed" }, now);
  assert.throws(() => applyMutation(state, "owner", next, now), /vừa được cập nhật/);
});
test("invalid shops and times never partly update a round", () => {
  const patches = [
    { shopIds: [] }, { shopIds: ["moc-sample", "moc-sample"] }, { shopIds: ["missing"] },
    { deadline: "invalid" }, { deadline: new Date(now - 1).toISOString() }, { deadline: future(24 * 91) },
    { delivery: future(1) }, { title: "" }, { reopen: "yes" },
  ];
  for (const patch of patches) {
    const state = fixture(), before = structuredClone(state);
    assert.throws(() => applyMutation(state, "owner", edit(state, patch), now));
    assert.deepEqual(state, before);
  }
  const state = fixture();
  state.shops[1].archived = true;
  assert.throws(() => applyMutation(state, "owner", edit(state, { shopIds: ["shop-b"] }), now), /thư viện/);
});
test("a concurrent order prevents removal of its shop, including legacy orders", () => {
  for (const legacy of [true, false]) {
    const state = multi(), payload = edit(state, { shopIds: ["shop-b"] });
    place(state, [item()]);
    if (legacy) delete state.orders[0].items[0].shopId;
    const before = structuredClone(state);
    assert.throws(() => applyMutation(state, "owner", payload, now), /đã có món/);
    assert.deepEqual(state, before);
  }
});
test("unused shops may be removed and a secondary active shop cannot be deleted", () => {
  const state = multi();
  assert.throws(() => applyMutation(state, "owner", { action: "deleteShop", shopId: "shop-b" }, now), /đang dùng/);
  applyMutation(state, "owner", edit(state, { shopIds: ["moc-sample"] }), now);
  applyMutation(state, "owner", { action: "deleteShop", shopId: "shop-b" }, now);
  assert.equal(state.shops[1].archived, true);
});
test("a manually closed round reopens only when explicitly requested for the current round", () => {
  const state = fixture();
  state.rounds[0].status = "closed";
  applyMutation(state, "owner", edit(state), now);
  assert.equal(state.rounds[0].status, "closed");
  state.activeRoundId = "another";
  assert.throws(() => applyMutation(state, "owner", edit(state, { reopen: true }), now), /đợt hiện tại/);
  state.activeRoundId = state.rounds[0].id;
  applyMutation(state, "owner", edit(state, { reopen: true }), now);
  assert.equal(state.rounds[0].status, "open");
});
test("round changes are locked after sending, receiving, saving a bill or receiving payment", () => {
  for (const lock of ["ordered", "arrived", "payment", "paid", "reported"]) {
    const state = multi();
    place(state, [item()]);
    state.rounds[0].status = "closed";
    if (lock === "ordered" || lock === "arrived") state.rounds[0].status = lock;
    if (lock === "payment") state.rounds[0].payment = { version: 1, status: "draft" };
    if (lock === "paid") state.orders[0].paid = true;
    if (lock === "reported") state.orders[0].paymentReportedAt = future(-1);
    const before = structuredClone(state);
    assert.throws(() => applyMutation(state, "owner", edit(state, { reopen: true }), now), /Đợt đã/);
    assert.deepEqual(state, before);
  }
});
test("server resolves the correct shop even when product IDs collide and ignores forged price/name", () => {
  const state = multi();
  place(state, [item(), item("shop-b", { quantity: 2 })]);
  const order = state.orders[0];
  assert.equal(order.total, 75000);
  assert.deepEqual(order.items.map(i => [i.shopId, i.shopName, i.price]), [
    ["moc-sample", "Mộc Morning Café", 35000], ["shop-b", "Quán B", 20000],
  ]);
  assert.equal(order.items[1].sugar, "");
});
test("old saved carts fall back to the legacy primary shop", () => {
  const state = multi(), oldItem = item();
  delete oldItem.shopId;
  place(state, [oldItem]);
  assert.equal(state.orders[0].items[0].shopId, "moc-sample");
});
test("unselected, missing, archived and sold-out shops/items are rejected atomically", () => {
  const state = fixture();
  assert.throws(() => place(state, [item("shop-b")]), /không được mở/);
  assert.equal(state.orders.length, 0);
  multi(state);
  assert.throws(() => place(state, [item(), item("shop-b", { drinkId: "missing" })]), /đã hết/);
  state.shops[1].items[0].available = false;
  assert.throws(() => place(state, [item(), item("shop-b")]), /đã hết/);
  state.shops[1].archived = true;
  assert.throws(() => place(state, [item("shop-b")]), /không còn nhận/);
  assert.equal(state.orders.length, 0);
});
test("mixed orders can be edited and cancelled with one receipt, without duplicates on retry", () => {
  const state = multi();
  place(state, [item(), item("shop-b")]);
  place(state, [item("shop-b", { quantity: 3 })], { id: "edited", editId: "order-a" });
  place(state, [item("shop-b", { quantity: 3 })], { id: "edited", editId: "order-a" });
  assert.equal(state.orders.length, 1);
  assert.equal(state.orders[0].total, 60000);
  applyMutation(state, "guest:a", { action: "cancelOrder", orderId: "edited" }, now);
  assert.equal(state.orders.length, 0);
});
test("shop copy and image exports contain only that shop's quantities, no team prices or default choices", () => {
  const state = multi();
  place(state, [item(), item("shop-b", { quantity: 2 })]);
  const round = state.rounds[0], shopB = state.shops[1];
  const sliced = ordersForShop(round, shopB.id, state.orders);
  assert.equal(sliced.length, 1); assert.equal(sliced[0].total, 40000);
  for (const byPerson of [false, true]) {
    const text = shopOrderText(round, shopB, state.orders, byPerson);
    assert.match(text, /Bánh tráng.*SL: 2/);
    assert.ok(!text.includes("Cà phê sữa đá")); assert.ok(!text.includes("Bình thường"));
    assert.ok(!text.includes("35.000đ")); assert.match(text, /APACHE 2/);
  }
  const exported = exportOrderSummary(round, shopB, state.orders, undefined, "shop");
  assert.equal(exported.totalLabel, "Tổng số lượng: 2"); assert.equal(exported.sections[0].rows.length, 1);
  assert.equal(state.orders[0].items.length, 2);
});
test("one person buying from two shops receives one discount share and one full team bill", () => {
  const state = multi();
  place(state, [item(), item("shop-b")]);
  applyMutation(state, "guest:b", { action: "placeOrder", id: "other", roundId: state.rounds[0].id, name: "Bình", items: [item("shop-b")] }, now);
  const round = state.rounds[0];
  round.status = "closed";
  const recipients = paymentRecipients(round, state.orders, 55000);
  assert.equal(recipients.length, 2);
  assert.deepEqual(recipients.map(r => r.discount), [10000, 10000]);
  const publicData = publicState(state, { userId: "owner", signedIn: true, name: "Host" });
  const team = exportOrderSummary(round, state.shops[1], publicData.orders, publicData.payments[0], "team", state.shops);
  assert.equal(team.totalLabel, "Tổng tạm tính: 75.000đ");
  assert.equal(team.sections.length, 2);
  const details = team.sections[0].rows.map(row => row.details).join(" ");
  assert.match(details, /Mộc Morning Café/); assert.match(details, /Quán B/);
});
test("summary grouping never merges identical drink IDs from distinct shops", () => {
  const state = multi();
  state.shops[1].items[0] = structuredClone(state.shops[0].items[0]);
  place(state, [item(), item("shop-b")]);
  assert.equal(orderSummary(state.rounds[0], state.shops[0], state.orders).sections[0].rows.length, 2);
});
