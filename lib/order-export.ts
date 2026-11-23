import { itemDetails, itemShopName, money, normalize, ordersForShop, orderSummary, roundShopIds, type CartItem, type Order, type PaymentRecipient, type PaymentView, type Round, type Shop } from "./model";

export type ExportAudience = "shop" | "team";
type BillRow = { name: string; details: string; quantity: number; people: string[] };
type BillSection = { heading: string; total?: number; rows: BillRow[] };
export type ExportSummary = {
  audience: ExportAudience;
  shop: string;
  delivery: string;
  totalLabel: string;
  sections: BillSection[];
  paymentQr?: { url: string; bankName: string; accountHolder: string; accountNumber: string };
};

function billRow(item: CartItem, quantity = item.quantity, people: string[] = [], shopName = ""): BillRow {
  const unit = normalize(item.size).replace(/\s+/g, " ");
  const generic = /^(?:(?:0?1|mot)\s*)?(?:ly|coc|phan|suat|chai|hop|cai|chen|to|goi|bich|hu)$/.test(unit)
    || ["tieu chuan", "mac dinh", "binh thuong"].includes(unit);
  const variant = generic ? "" : item.size;
  const details = [shopName, itemDetails(item, variant)].filter(Boolean).join(" · ");
  return { name: item.name, details, quantity, people };
}

function shopBill(round: Round, shop: Shop, orders: Order[], byPerson = false): ExportSummary {
  const summary = orderSummary(round, shop, ordersForShop(round, shop.id, orders), byPerson);
  return {
    audience: "shop", shop: shop.name, delivery: round.delivery, totalLabel: "Tổng số lượng: " + summary.cups,
    sections: summary.sections.map(section => ({
      heading: section.heading,
      rows: section.rows.map(row => billRow(row.item, row.quantity, row.people)),
    })),
  };
}

export function teamBill(round: Round, shops: Shop[], orders: Order[],
  recipients?: Pick<PaymentRecipient, "name" | "amount" | "orderIds">[], provisional = true): ExportSummary {
  const relevant = orders.filter(o => o.roundId === round.id);
  const byId = new Map(relevant.map(order => [order.id, order]));
  const multiShop = roundShopIds(round).length > 1;
  const groups = recipients ?? relevant.map(o => ({ name: o.name, amount: o.total, orderIds: [o.id] }));
  const sections = groups.map(person => ({
    heading: person.name,
    total: round.invitation?.active ? 0 : person.amount,
    rows: person.orderIds.flatMap(id => (byId.get(id)?.items ?? []).map(item =>
      billRow(item, item.quantity, [], multiShop ? itemShopName(item, round, shops) : ""))),
  }));
  const amount = sections.reduce((sum, section) => sum + section.total, 0);
  const label = provisional && !round.invitation?.active ? "Tổng tạm tính" : "Tổng cả team";
  return { audience: "team", shop: "", delivery: round.delivery, totalLabel: label + ": " + money(amount), sections };
}

export function exportOrderSummary(round: Round, shop: Shop, orders: Order[], payment: PaymentView | undefined,
  audience: ExportAudience, shops: Shop[] = [shop]): ExportSummary {
  if (audience === "shop") return shopBill(round, shop, orders);
  const current = payment?.roundId === round.id ? payment : undefined;
  const summary = teamBill(round, shops, orders, current?.recipients, !current?.version);
  if (current?.version && current.status === "open" && current.qrImage && !round.invitation?.active &&
    current.recipients.some(recipient => recipient.amount > 0)) {
    summary.paymentQr = {
      url: "/api/payment-qr/" + encodeURIComponent(current.qrImage) + "?v=" + current.version,
      bankName: current.bankName, accountHolder: current.accountHolder, accountNumber: current.accountNumber,
    };
  }
  return summary;
}

export function billText(summary: ExportSummary): string {
  const lines = summary.audience === "shop" ? ["APACHE 2 — ĐƠN ĐẶT MÓN", summary.shop] : ["Bill team"];
  lines.push(summary.totalLabel);
  for (const section of summary.sections) {
    if (section.heading) lines.push("", section.total === undefined ? section.heading : section.heading + " — " + money(section.total));
    for (const row of section.rows) {
      if (!section.heading) lines.push("");
      lines.push(row.name + "  |  SL: " + row.quantity);
      if (row.details) lines.push("  " + row.details);
      if (row.people.length) lines.push("  Người đặt: " + row.people.join(", "));
    }
  }
  return lines.join("\n");
}

export function shopOrderText(round: Round, shop: Shop, orders: Order[], byPerson = false) {
  return billText(shopBill(round, shop, orders, byPerson));
}
