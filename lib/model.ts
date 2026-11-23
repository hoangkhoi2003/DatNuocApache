export type Variant = { name: string; price: number };
export type ItemKind = "drink" | "food";
export type Drink = { id: string; name: string; category: string; description: string; variants: Variant[]; toppings: Variant[]; available: boolean; art: string; kind?: ItemKind; image?: string; sugarAdjustable?: boolean };
export type Shop = { id: string; name: string; description: string; items: Drink[]; images: string[]; coverImage?: string; toppingMenu?: Variant[]; sample?: boolean; archived?: boolean; updatedAt: string; sugarAdjustable?: boolean };
export type PaymentSettings = { version: number; status: "draft" | "open" | "paused"; locked: boolean; finalTotal: number; qrImage: string; bankName: string; accountNumber: string; accountHolder: string; note: string };
export type PaymentRecipient = { id: string; name: string; orderIds: string[]; subtotal: number; discount: number; surcharge: number; amount: number; reference: string; paid: boolean; reportedAt?: string; covered?: number; receivedAmount?: number };
export type PaymentView = Omit<PaymentSettings, "finalTotal"> & { roundId: string; recipients: PaymentRecipient[]; subtotal?: number; finalTotal?: number; people?: number };
export type Invitation = { active: boolean; host: string; message: string; version: number; updatedAt: string };
export type Round = { id: string; shopId: string; shopIds?: string[]; title: string; deadline: string; delivery: string; status: "open" | "closed" | "ordered" | "arrived"; createdAt: string; payment?: PaymentSettings; invitation?: Invitation };
export type CartItem = { key: string; drinkId: string; shopId?: string; shopName?: string; name: string; size: string; price: number; sugar: string; ice: string; toppings: string[]; note: string; quantity: number; art: string; kind?: ItemKind; image?: string };
export type Order = { id: string; userId: string; roundId: string; name: string; items: CartItem[]; total: number; createdAt: string; updatedAt?: string; paid: boolean; mine?: boolean; paymentReportedAt?: string };
export type State = { ownerId: string; shops: Shop[]; rounds: Round[]; activeRoundId: string; orders: Order[] };
export type Viewer = { signedIn: boolean; name: string; admin: boolean };
export type PublicState = Omit<State, "ownerId"> & { viewer: Viewer; team: {people:number; cups:number}; payments?: PaymentView[] };
export const BRAND_NAME = "trạm nước Vê Rờ";
export const MAX_MENU_IMAGES = 20;
export const money = (n: number) => new Intl.NumberFormat("vi-VN").format(n) + "đ";
export const sugarOptions = ["Bình thường", "70% đường", "50% đường", "30% đường", "Không đường"];
export const iceOptions = ["Bình thường", "Ít đá", "Không đá", "Nóng"];
export const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
export const drinkCategories = ["Cà phê", "Trà sữa", "Trà trái cây", "Matcha", "Nước ép", "Sinh tố", "Đá xay", "Soda", "Sữa tươi", "Sữa chua", "Đồ uống khác"];
export const foodCategories = ["Bánh tráng", "Ăn vặt", "Bánh ngọt", "Đồ ăn sáng", "Đồ ăn khác"];
export function itemKind(item: { kind?: ItemKind; category?: string; name?: string; art?: string }): ItemKind {
  if (item.kind) return item.kind;
  const category = normalize(item.category || "");
  if (foodCategories.some(c => normalize(c) === category) || /^(banh|do an|an vat|snack|food|dessert)(\s|$)/.test(category)) return "food";
  if (drinkCategories.some(c => normalize(c) === category)) return "drink";
  return item.art === "food" || /^(banh|kho ga|kho bo|ca vien|bo vien|xuc xich|khoai tay chien|nem chua|com|bun|mi tron|xoi)(\s|$)/.test(normalize(item.name || "")) ? "food" : "drink";
}
export function canAdjustSugar(item: Pick<Drink, "kind" | "name" | "art" | "sugarAdjustable">, shop?: Pick<Shop, "sugarAdjustable">) {
  return itemKind(item) === "drink" && (item.sugarAdjustable ?? shop?.sugarAdjustable ?? true);
}
export function sugarSettingsRevision(shop: Shop) {
  return JSON.stringify([shop.sugarAdjustable ?? true, shop.items.map(item => [item.id, item.sugarAdjustable ?? null])]);
}
export function quantityLabel(items: Pick<CartItem, "quantity" | "kind" | "name" | "art">[]) {
  let drinks = 0, food = 0;
  for (const item of items) { if (itemKind(item) === "food") food += item.quantity; else drinks += item.quantity; }
  return [drinks ? drinks + " ly" : "", food ? food + " phần" : ""].filter(Boolean).join(" · ") || "0 món";
}
export function itemOptions(item: CartItem) {
  return [item.size, ...(itemKind(item) === "drink" ? [item.sugar, item.ice] : [])].filter(Boolean).join(" · ");
}
export function orderRevision(order: Order) {
  return JSON.stringify([order.updatedAt || order.createdAt, order.total, order.items.map(i => [i.key, i.quantity, i.price])]);
}
export function roundShopIds(round?: Round): string[] {
  if (!round) return [];
  return round.shopIds?.length ? round.shopIds : [round.shopId];
}
export function itemShopId(item: CartItem, round: Round): string {
  // Old orders and saved carts predate per-item shop snapshots.
  return item.shopId || round.shopId;
}
export function itemShopName(item: CartItem, round: Round, shops: Shop[]): string {
  return item.shopName || shops.find(shop => shop.id === itemShopId(item, round))?.name || "Quán trong đợt";
}
export function ordersForShop(round: Round, shopId: string, orders: Order[]): Order[] {
  return orders.filter(order => order.roundId === round.id).flatMap(order => {
    const items = order.items.filter(item => itemShopId(item, round) === shopId);
    return items.length ? [{...order, items, total: items.reduce((sum, item) => sum + item.price * item.quantity, 0)}] : [];
  });
}
export function roundRevision(round: Round): string {
  return JSON.stringify([round.title, round.shopId, roundShopIds(round), round.deadline, round.delivery, round.status]);
}
export function roundEditReason(round: Round, orders: Order[], paymentVersion = round.payment?.version || 0): string {
  if (round.status === "ordered" || round.status === "arrived") return "Đợt đã gửi quán hoặc đã nhận món.";
  if (paymentVersion || orders.some(order => order.roundId === round.id && (order.paid || order.paymentReportedAt))) {
    return "Đợt đã chốt bill hoặc có thông tin thanh toán.";
  }
  return "";
}
export const isOpen = (r?: Round, now = Date.now()) => !!r && r.status === "open" && new Date(r.deadline).getTime() > now;
export const artFor = (s: string) => {
  const n = normalize(s);
  if (itemKind({ name: s }) === "food") return "food";
  if (/matcha/.test(n)) return "matcha";
  if (/ca phe|coffee|bac xiu|latte|espresso/.test(n)) return "coffee";
  if (/tra sua|tran chau/.test(n)) return "milk";
  if (/ep|cam|chanh|xoai/.test(n)) return "juice";
  return "tea";
};
export function seedState(ownerId = ""): State {
  const specs: [string, string, number, string, string][] = [
    ["Cà phê sữa đá", "Cà phê", 35000, "Đậm vị cà phê Việt, ngọt béo vừa đủ.", "coffee"],
    ["Matcha latte", "Matcha", 49000, "Matcha thanh nhẹ, sữa tươi mềm mịn.", "matcha"],
    ["Trà đào cam sả", "Trà trái cây", 45000, "Đào thơm, cam tươi, sả dịu mát.", "tea"],
    ["Bạc xỉu", "Cà phê", 39000, "Một chút cà phê, thật nhiều dịu dàng.", "coffee"],
    ["Trà sữa ô long", "Trà sữa", 42000, "Hương trà rang quyện cùng sữa thơm.", "milk"],
    ["Nước cam tươi", "Nước ép", 45000, "Tươi mát, đánh thức một ngày mới.", "juice"],
    ["Matcha dâu", "Matcha", 55000, "Matcha xanh và một chút dâu ngọt.", "matcha"],
    ["Trà vải hoa nhài", "Trà trái cây", 45000, "Thanh hương nhài, ngọt thơm trái vải.", "tea"],
  ];
  const vn = new Date(Date.now() + 7 * 3600000);
  const next = new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate() + 1, 2));
  return {
    ownerId,
    shops: [{ id: "moc-sample", name: "Mộc Morning Café", description: "Một góc nhỏ, những thức uống thật ngon.", sample: true, updatedAt: new Date().toISOString(), images: [], items: specs.map((s, i) => ({ id: "sample-" + i, name: s[0], category: s[1], variants: [{ name: "M", price: s[2] }, { name: "L", price: s[2] + 7000 }], description: s[3], toppings: [{ name: "Trân châu", price: 5000 }, { name: "Kem sữa", price: 8000 }], available: true, art: s[4] })) }],
    rounds: [{ id: "first-morning", shopId: "moc-sample", title: "Hẹn team một ly sáng", deadline: next.toISOString(), delivery: new Date(next.getTime() + 1800000).toISOString(), status: "open", createdAt: new Date().toISOString() }],
    activeRoundId: "first-morning", orders: [],
  };
}

export function itemDetails(item: CartItem, variant = item.size) {
  const custom = (value: string) => value.trim() && normalize(value) !== "binh thuong";
  return [variant, itemKind(item) === "drink" && custom(item.sugar) ? item.sugar : "", itemKind(item) === "drink" && custom(item.ice) ? item.ice : "",
    item.toppings.length ? "+ " + [...item.toppings].sort().join(", ") : "",
    item.note.trim() ? "Ghi chú: " + item.note.trim() : ""].filter(Boolean).join(" · ");
}
export function itemDescription(item: CartItem) {
  return [item.name, itemDetails(item)].filter(Boolean).join(" · ");
}
export type SummaryRow = { item: CartItem; description: string; quantity: number; total: number; people: string[] };
export type SummarySection = { heading: string; total?: number; rows: SummaryRow[] };
export type OrderSummary = { title: string; shop: string; delivery: string; cups: number; quantityLabel?: string; total: number; byPerson: boolean; sections: SummarySection[] };
export function orderSummary(round: Round, shop: Shop, orders: Order[], byPerson = false): OrderSummary {
  const relevant = orders.filter(o => o.roundId === round.id);
  const total = relevant.reduce((n, o) => n + o.total, 0);
  const cups = relevant.reduce((n, o) => n + o.items.reduce((t, i) => t + i.quantity, 0), 0);
  const sections: SummarySection[] = [];
  if (byPerson) for (const order of relevant) sections.push({
    heading: order.name, total: order.total,
    rows: order.items.map(i => ({ item: i, description: itemDescription(i), quantity: i.quantity, total: i.quantity * i.price, people: [] })),
  });
  else {
    const groups = new Map<string, SummaryRow>();
    for (const order of relevant) for (const item of order.items) {
      // Use structured fields, not the display label, so separators in names or
      // historical price changes cannot merge distinct order configurations.
      const key = JSON.stringify([itemShopId(item, round), item.drinkId, item.name, item.size, item.sugar, item.ice, [...item.toppings].sort(), item.note.trim(), item.price]);
      const row = groups.get(key) ?? { item, description: itemDescription(item), quantity: 0, total: 0, people: [] };
      row.quantity += item.quantity; row.total += item.quantity * item.price;
      row.people.push(order.name + " (" + item.quantity + ")"); groups.set(key, row);
    }
    sections.push({ heading: "", rows: [...groups.values()] });
  }
  return { title: round.title, shop: shop.name, delivery: round.delivery, cups, quantityLabel: quantityLabel(relevant.flatMap(o => o.items)), total, byPerson, sections };
}
export function summaryText(round: Round, shop: Shop, orders: Order[], byPerson = false) {
  const summary = orderSummary(round, shop, orders, byPerson);
  const lines = [summary.title + " — " + summary.shop, summary.quantityLabel + " · " + money(summary.total), ""];
  for (const section of summary.sections) {
    if (section.heading) lines.push(section.heading + " — " + money(section.total || 0));
    for (const row of section.rows) {
      lines.push((byPerson ? "  " : "") + row.quantity + " × " + row.description);
      if (row.people.length) lines.push("  " + row.people.join(", "));
      if (!byPerson) lines.push("");
    }
    if (byPerson) lines.push("");
  }
  return lines.join("\n");
}
