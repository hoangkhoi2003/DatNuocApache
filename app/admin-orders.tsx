"use client";
import { useState } from "react";
import { Check, Clock3, Gift, Search, Trash2, X } from "lucide-react";
import { itemKind, itemShopName, roundShopIds, quantityLabel, money, normalize, type CartItem, type Order, type PaymentRecipient, type PaymentView, type PublicState, type Round, type Shop } from "../lib/model";
import { paymentText } from "../lib/payments";
import { Empty } from "./ui";
import { RemoveOrderItem } from "./remove-order-item";

type Filter = "all" | "unpaid" | "reported" | "paid" | "invited";
const labels: Record<Filter, string> = { all: "Tất cả", unpaid: "Chưa thu", reported: "Chờ xác nhận", paid: "Đã thu / 0đ", invited: "Được mời" };
const time = (value: string) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" }).format(new Date(value));

export function AdminOrders({ round, shops = [], orders, payment, posting, mutate, onCopy }: {
  round: Round; shops?: Shop[]; orders: Order[]; payment: PaymentView; posting: boolean;
  mutate: (payload: Record<string, unknown>, message?: string) => Promise<PublicState>;
  onCopy: (text: string) => void;
}) {
  const [query, setQuery] = useState(""), [filter, setFilter] = useState<Filter>("all"), [error, setError] = useState("");
  const [removeTarget, setRemoveTarget] = useState<{order:Order;item:CartItem}|null>(null);
  const removalReason = round.status === "ordered" || round.status === "arrived" ? "Đợt đã gửi quán hoặc đã nhận món." : payment.locked || payment.status === "open" || orders.some(o => o.paid || o.paymentReportedAt) ? "Đợt đã mở thanh toán hoặc có thông tin chuyển tiền; giữ nguyên đơn để đối soát." : "";
  const invited = !!round.invitation?.active;
  const status = (r: PaymentRecipient): Filter => invited ? "invited" : r.paid || r.amount === 0 ? "paid" : r.reportedAt ? "reported" : "unpaid";
  // Use the server's recipient IDs: names alone must never merge different people's bills.
  const rows = payment.recipients.map(recipient => ({ recipient, orders: orders.filter(o => recipient.orderIds.includes(o.id)) }))
    .sort((a, b) => a.recipient.name.localeCompare(b.recipient.name, "vi"));
  const visible = rows.filter(row => (filter === "all" || status(row.recipient) === filter) && normalize([
    row.recipient.name, row.recipient.reference, ...row.orders.flatMap(o => o.items.flatMap(i => [i.name, itemShopName(i, round, shops), i.note, ...i.toppings]))
  ].join(" ")).includes(normalize(query)));
  async function update(payload: Record<string, unknown>, paid: boolean) {
    setError("");
    try { await mutate({ ...payload, paid, roundId: round.id, version: payment.version, invitationVersion: round.invitation?.version || 0 }, paid ? "Đã xác nhận nhận tiền." : "Đã bỏ xác nhận nhận tiền."); }
    catch (e) { setError(e instanceof Error ? e.message : "Chưa cập nhật được. Thử lại nhé."); }
  }
  if (!orders.length) return <Empty title="Chưa có đơn trong đợt này" text="Team chọn món xong, danh sách sẽ tự cập nhật."/>;
  return <section className="order-desk" aria-label="Đơn hàng và đối soát">
    <div className="order-desk-heading"><div><span className="eyebrow">TỪNG NGƯỜI · TỪNG MÓN</span><h2>Đơn của team <span>{rows.length} người</span></h2><p>Món, tùy chọn và số tiền của mỗi người ở cùng một chỗ.</p></div><button className="secondary" onClick={() => onCopy(paymentText(round, payment.recipients, {provisional:!payment.version,collectionOpen:payment.status==="open"}))}>Copy {invited ? "bill được mời" : "bill từng người"}</button></div>
    <div className="order-desk-tools"><label className="search-box"><Search size={18}/><input aria-label="Tìm người nhận hoặc món" placeholder="Tìm tên, món hoặc ghi chú…" value={query} onChange={e => setQuery(e.target.value)}/>{query && <button aria-label="Xóa tìm đơn" onClick={() => setQuery("")}><X size={16}/></button>}</label><span className="order-result-count" role="status">Hiện {visible.length}/{rows.length} người</span></div>
    <div className="order-filters" role="group" aria-label="Lọc trạng thái thanh toán">{(["all", ...(invited ? ["invited"] : ["unpaid", "reported", "paid"])] as Filter[]).map(f => <button key={f} aria-pressed={filter === f} className={filter === f ? "active" : ""} onClick={() => setFilter(f)}>{labels[f]}<span>{f === "all" ? rows.length : rows.filter(r => status(r.recipient) === f).length}</span></button>)}</div>
    {!invited && <p className="order-desk-help">{payment.version ? "Kiểm tra giao dịch ngân hàng rồi xác nhận nhận tiền ở từng người." : "Chưa chốt bill cuối cùng. Số tiền bên dưới là giá món trước khuyến mãi."}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <p className="order-desk-help">{removalReason || "Đặt nhầm món? Bấm biểu tượng thùng rác ở món cần xóa hoặc bớt số lượng."}</p>
    <div className="recipient-order-list">{visible.map(({ recipient: r, orders: memberOrders }) => <article className={"recipient-order status-" + status(r)} key={r.id} aria-label={"Đơn của " + r.name}>
      <header className="recipient-order-person"><span className="recipient-avatar" aria-hidden="true">{r.name.trim().split(/\s+/).slice(-1)[0].slice(0, 1).toLocaleUpperCase("vi")}</span><div><h3>{r.name}</h3><p>{quantityLabel(memberOrders.flatMap(o => o.items))} · {memberOrders.length} đơn</p><span className={"order-payment-badge " + status(r)}>{invited ? <Gift size={12}/> : status(r) === "paid" ? <Check size={12}/> : <Clock3 size={12}/>} {invited ? "Được mời" : r.amount === 0 ? "Không cần chuyển" : r.paid ? "Đã nhận tiền" : r.reportedAt ? "Chờ xác nhận" : "Chưa thu"}</span></div></header>
      <div className="recipient-order-items">{memberOrders.map(o => <div className="recipient-order-batch" key={o.id}><div className="order-batch-meta"><span>Đặt lúc {time(o.createdAt)}{o.updatedAt ? " · sửa " + time(o.updatedAt) : ""}</span>{!payment.version && !invited && <label className="legacy-payment"><input type="checkbox" checked={o.paid} disabled={posting} onChange={e => update({ action: "markPaid", orderId: o.id }, e.target.checked)}/>{o.paid ? "Đã thu đơn này" : "Đã nhận tiền đơn này"}</label>}</div>{o.items.map(i => <div className="desk-drink" key={i.key}><span className="desk-quantity">{i.quantity}×</span><div className="desk-drink-info"><strong>{i.name}</strong>{roundShopIds(round).length>1&&<small className="item-shop-name">{itemShopName(i,round,shops)}</small>}<div className="desk-options"><span>{i.size}</span>{itemKind(i) === "drink" && i.sugar && i.sugar !== "Bình thường" && <span>{i.sugar}</span>}{itemKind(i) === "drink" && i.ice && i.ice !== "Bình thường" && <span>{i.ice}</span>}</div>{i.toppings.length > 0 && <p className="desk-toppings">+ {i.toppings.join(", ")}</p>}{i.note && <p className="desk-note">Ghi chú: {i.note}</p>}</div><div className="desk-line-price"><b>{money(i.price * i.quantity)}</b>{i.quantity > 1 && <small>{money(i.price)}/{itemKind(i) === "food" ? "phần" : "ly"}</small>}<button className="icon-button danger remove-order-item" disabled={posting || !!removalReason} title={removalReason || "Xóa món đặt nhầm"} aria-label={"Xóa " + i.name + " khỏi đơn của " + o.name} onClick={() => setRemoveTarget({order:o,item:i})}><Trash2 size={15}/></button></div></div>)}</div>)}</div>
      <aside className="recipient-order-bill"><dl><div><dt>Tiền món</dt><dd>{money(r.subtotal)}</dd></div>{r.discount > 0 && <div className="discount-amount"><dt>Khuyến mãi</dt><dd>−{money(r.discount)}</dd></div>}{r.surcharge > 0 && <div><dt>Phụ phí</dt><dd>+{money(r.surcharge)}</dd></div>}</dl><div className="desk-bill-total"><span>{invited ? "Bạn được mời" : !payment.version ? "Tạm tính" : r.paid ? "Đã thanh toán" : "Cần chuyển"}</span><strong>{money(r.amount)}</strong></div>
        {invited ? <p className="desk-bill-note">{r.receivedAmount ? "Đã thu trước đó " + money(r.receivedAmount) + ". Cần đối chiếu hoàn tiền." : r.reportedAt || r.paid ? "Có thông tin chuyển tiền trước khi được mời. Cần đối chiếu." : "Không cần thu tiền."}</p> : payment.version > 0 && <><code className="desk-reference">{r.reference}</code>{r.amount > 0 && <button className={r.paid ? "text-button" : "secondary"} disabled={posting || !payment.locked} onClick={() => update({ action: "markRecipientPaid", recipientId: r.id }, !r.paid)}>{r.paid ? "Bỏ xác nhận đã nhận" : <><Check size={15}/>Xác nhận nhận tiền</>}</button>}{!payment.locked && r.amount > 0 && <p className="desk-bill-note">Mở thanh toán để bắt đầu đối soát.</p>}</>}
      </aside>
    </article>)}</div>
    {!visible.length && <Empty title="Không có đơn phù hợp" text="Thử tên khác hoặc bỏ bộ lọc trạng thái."><button className="secondary" onClick={() => { setQuery(""); setFilter("all"); }}>Xem tất cả đơn</button></Empty>}
    {removeTarget && <RemoveOrderItem order={removeTarget.order} item={removeTarget.item} round={round} payment={payment} posting={posting} mutate={mutate} onClose={() => setRemoveTarget(null)}/>}
  </section>;
}
