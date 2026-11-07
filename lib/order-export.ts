import { BRAND_NAME, itemKind, itemShopName, money, ordersForShop, orderSummary, roundShopIds, type Order, type OrderSummary, type PaymentView, type Round, type Shop } from "./model";

export type ExportAudience = "shop" | "team";
export type ExportSummary = OrderSummary & {
  brand?: string; subtitle?: string; showPrices?: boolean; totalLabel?: string; footer?: string;
  intro?: string[];
  sections: (OrderSummary["sections"][number] & { details?: string[] })[];
};

export function exportOrderSummary(round: Round, shop: Shop, orders: Order[], payment: PaymentView | undefined, audience: ExportAudience, shops: Shop[] = [shop]): ExportSummary {
  const scopedOrders = audience === "shop" ? ordersForShop(round, shop.id, orders) : orders;
  const base = orderSummary(round, shop, scopedOrders, false);
  if (audience === "shop") return { ...base, title: "", brand: "APACHE 2", subtitle: "ĐƠN ĐẶT MÓN", showPrices: false,
    totalLabel: "TỔNG SỐ LƯỢNG: " + base.quantityLabel, footer: "Tên người đặt được ghi dưới từng món" };

  const relevant = orders.filter(o => o.roundId === round.id);
  // Server recipient IDs preserve separate bills for people who share a name.
  const recipients = payment?.roundId === round.id ? payment.recipients : relevant.map(o => ({
    id: o.id, name: o.name, orderIds: [o.id], subtotal: o.total, discount: 0, surcharge: 0,
    amount: round.invitation?.active ? 0 : o.total, paid: o.paid, reference: "", reportedAt: o.paymentReportedAt,
    receivedAmount: round.invitation?.active && o.paid ? o.total : 0,
  }));
  const invited = !!round.invitation?.active, final = !!payment?.version;
  const total = recipients.reduce((n, r) => n + r.amount, 0);
  return { ...base, shop: roundShopIds(round).map(id => shops.find(s => s.id === id)?.name || orders.flatMap(o => o.items).find(i => i.shopId === id)?.shopName || "Quán trong đợt").join(" · "), brand: BRAND_NAME, subtitle: "BILL CHI TIẾT CHO TEAM", byPerson: true, showPrices: true,
    totalLabel: "TỔNG " + base.quantityLabel + " · " + (invited ? "TEAM CẦN TRẢ: 0đ" : final ? "BILL CUỐI: " + money(total) : "TẠM TÍNH: " + money(base.total)),
    footer: invited ? "Được mời nước · Không cần chuyển tiền" : final ? "Bill đã gồm điều chỉnh khuyến mãi / phụ phí" : "Tạm tính · Chưa chốt khuyến mãi / phí giao hàng",
    intro: ["Tiền món cả team: " + money(base.total),
      ...(invited ? ["Người mời: " + round.invitation!.host, "Thanh toán đã đóng. Mọi người không cần chuyển tiền."] : final ? ["Khuyến mãi / phụ phí được chia đều theo người nhận."] : ["Chưa chốt bill cuối cùng. Số tiền này có thể thay đổi."])],
    sections: recipients.map(r => {
      const own = relevant.filter(o => r.orderIds.includes(o.id));
      return { heading: r.name, total: r.amount, rows: own.flatMap(o => o.items.map(i => ({
        quantity: i.quantity, total: i.price * i.quantity, people: [],
        description: [i.name, roundShopIds(round).length > 1 ? "Quán: " + itemShopName(i, round, shops) : "", (itemKind(i) === "food" ? "Phần / loại: " : "Size ") + i.size, ...(itemKind(i) === "drink" ? ["Đường: " + (i.sugar || "Bình thường"), "Đá: " + (i.ice || "Bình thường")] : []),
          i.toppings.length ? "Topping: " + i.toppings.join(", ") : "", i.note.trim() ? "Ghi chú: " + i.note.trim() : "", "Đơn giá " + money(i.price)].filter(Boolean).join(" · "),
      }))), details: ["Tiền món: " + money(r.subtotal), ...(r.discount ? ["Khuyến mãi: −" + money(r.discount)] : []), ...(r.surcharge ? ["Phụ phí: +" + money(r.surcharge)] : []),
        invited ? "Được mời · Cần chuyển: 0đ" : (final ? "Số tiền sau điều chỉnh: " : "Tạm tính: ") + money(r.amount),
        ...(invited ? (r.receivedAmount ? ["Đã nhận trước khi mời: " + money(r.receivedAmount) + " · Liên hệ quản lý để đối chiếu."] : r.paid || r.reportedAt ? ["Có thông tin chuyển trước khi mời · Liên hệ quản lý để đối chiếu."] : []) : [r.amount === 0 ? "Không cần chuyển tiền" : r.paid ? "Đã xác nhận nhận tiền" : r.reportedAt ? "Đã báo chuyển · Chờ quản lý xác nhận" : "Chưa thanh toán", ...(final && r.reference ? ["Nội dung chuyển: " + r.reference] : [])]),
      ] };
    }),
  };
}

export function shopOrderText(round: Round, shop: Shop, orders: Order[], byPerson = false) {
  const summary = orderSummary(round, shop, ordersForShop(round, shop.id, orders), byPerson);
  return ["APACHE 2 — ĐƠN ĐẶT MÓN", shop.name, "Tổng: " + summary.quantityLabel, "",
    ...summary.sections.flatMap(section => [
      ...(section.heading ? [section.heading] : []),
      ...section.rows.flatMap(row => [row.quantity + " × " + row.description, ...(row.people.length ? ["  " + row.people.join(", ")] : []), ""]),
    ]),
  ].join("\n");
}
