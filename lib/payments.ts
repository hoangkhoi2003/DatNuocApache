import { money, type Order, type PaymentRecipient, type PaymentSettings, type Round, type State } from "./model";

export const emptyPayment = (finalTotal = 0): PaymentSettings => ({ version: 0, status: "draft", locked: false, finalTotal, qrImage: "", bankName: "", accountNumber: "", accountHolder: "", note: "" });

// Allocate whole đồng equally, capping discounts at each person's subtotal.
// Stable recipient order decides the (at most one đồng) rounding difference.
function equalShares(total: number, caps: number[]): number[] {
  const shares = caps.map(() => 0);
  let remaining = total, active = caps.map((_, i) => i).filter(i => caps[i] > 0);
  while (remaining && active.length) {
    const base = Math.floor(remaining / active.length), remainder = remaining % active.length;
    active.forEach((i, position) => {
      const addition = Math.min(caps[i] - shares[i], base + (position < remainder ? 1 : 0));
      shares[i] += addition; remaining -= addition;
    });
    active = active.filter(i => shares[i] < caps[i]);
  }
  return shares;
}

export function previewRecipients(recipients: PaymentRecipient[], finalTotal: number) {
  const subtotal = recipients.reduce((n, r) => n + r.subtotal, 0);
  const discounts = equalShares(Math.max(0, subtotal - finalTotal), recipients.map(r => r.subtotal));
  const surcharges = equalShares(Math.max(0, finalTotal - subtotal), recipients.map(() => Number.MAX_SAFE_INTEGER));
  return recipients.map((r, i) => ({...r, discount:discounts[i], surcharge:surcharges[i], amount:r.subtotal - discounts[i] + surcharges[i]}));
}

export function paymentRecipients(round: Round, orders: Order[], finalTotal?: number): PaymentRecipient[] {
  const grouped = new Map<string, Order[]>();
  for (const order of orders.filter(o => o.roundId === round.id).sort((a, b) => a.id.localeCompare(b.id, "en"))) {
    // Preserve Vietnamese accents: distinct names must not merge accidentally.
    const name = order.name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi");
    const key = JSON.stringify([order.userId, name]);
    grouped.set(key, [...(grouped.get(key) || []), order]);
  }
  const groups = [...grouped.values()], subtotals = groups.map(g => g.reduce((n, o) => n + o.total, 0));
  const subtotal = subtotals.reduce((a, b) => a + b, 0), target = finalTotal ?? round.payment?.finalTotal ?? subtotal;
  if (!Number.isSafeInteger(target) || target < 0) throw new Error("Tổng bill không hợp lệ.");
  const discounts = equalShares(Math.max(0, subtotal - target), subtotals);
  const surcharges = equalShares(Math.max(0, target - subtotal), groups.map(() => Number.MAX_SAFE_INTEGER));
  return groups.map((group, i) => ({
    id: group[0].id, name: group[0].name, orderIds: group.map(o => o.id), subtotal: subtotals[i],
    discount: discounts[i], surcharge: surcharges[i], amount: subtotals[i] - discounts[i] + surcharges[i],
    reference: "VR " + round.id.replace(/[^a-zA-Z0-9]/g, "").slice(-8).toUpperCase() + " " + String(i + 1).padStart(3, "0"),
    paid: group.every(o => o.paid), reportedAt: group.find(o => o.paymentReportedAt)?.paymentReportedAt,
  }));
}

export function canViewPaymentQr(state: State, userId: string, id: string) {
  if (state.ownerId && state.ownerId === userId) return true;
  return state.rounds.some(r => !r.invitation?.active && r.payment?.status === "open" && r.payment.qrImage === id && state.orders.some(o => o.roundId === r.id && o.userId === userId));
}

export function recipientBills(round: Round, orders: Order[]): PaymentRecipient[] {
  const recipients = paymentRecipients(round, orders);
  if (!round.invitation?.active) return recipients;
  return recipients.map(r => ({...r, covered:r.amount, amount:0,
    // Keep actual receipts separate from waived amounts; do not rewrite paid flags.
    receivedAmount:round.payment ? (r.paid ? r.amount : 0) : orders.filter(o => r.orderIds.includes(o.id) && o.paid).reduce((n, o) => n + o.total, 0),
  }));
}

export function paymentText(round: Round, recipients: PaymentRecipient[], options: { provisional?: boolean; collectionOpen?: boolean } = {}) {
  if (round.invitation?.active) return ["NƯỚC HÔM NAY ĐƯỢC MỜI · " + round.title,
    "Người mời: " + round.invitation.host, round.invitation.message,
    "Team không cần chuyển tiền. Thanh toán đã đóng.", "",
    ...recipients.map(r => r.name + " — Được mời · 0đ" + (r.paid || r.reportedAt || r.receivedAmount ? " · Đã có thông tin chuyển tiền trước đó, cần đối chiếu với quản lý." : "")),
  ].filter(line => line !== undefined).join("\n");
  const subtotal = recipients.reduce((n, r) => n + r.subtotal, 0), total = recipients.reduce((n, r) => n + r.amount, 0);
  const provisional = options.provisional ?? !round.payment?.version;
  const collectionOpen = !provisional && (options.collectionOpen ?? round.payment?.status === "open");
  return [(provisional ? "BILL TẠM TÍNH · " : "BILL THANH TOÁN · ") + round.title, "Tiền món: " + money(subtotal),
    total <= subtotal ? "Khuyến mãi: −" + money(subtotal - total) : "Phụ phí: +" + money(total - subtotal),
    (provisional ? "Tổng tạm tính: " : "Tổng cuối cùng: ") + money(total), "Chia khuyến mãi / phụ phí đều theo người nhận.",
    ...(provisional ? ["Bill chưa chốt, số tiền có thể thay đổi. Chưa cần chuyển tiền."] : !collectionOpen ? ["Thanh toán chưa mở. Chờ quản lý thông báo trước khi chuyển tiền."] : []), "",
    ...recipients.flatMap(r => [r.name + " — " + money(r.amount), "  Tiền món " + money(r.subtotal) + (r.discount ? " · giảm " + money(r.discount) : "") + (r.surcharge ? " · phụ phí " + money(r.surcharge) : ""), ...(collectionOpen && r.amount > 0 && !r.paid ? ["  Nội dung chuyển: " + r.reference] : []), ""]),
  ].join("\n");
}
