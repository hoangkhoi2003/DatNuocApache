"use client";
import { useRef, useState } from "react";
import { Check, Copy, CreditCard, Download, LoaderCircle, QrCode, Upload } from "lucide-react";
import { BRAND_NAME, money, type Order, type Shop, type PaymentView, type PublicState, type Round } from "../lib/model";
import { billText, teamBill } from "../lib/order-export";
import { previewRecipients } from "../lib/payments";
import { InvitedBill } from "./invitation";

type Mutate = (payload: Record<string, unknown>, message?: string) => Promise<PublicState>;
const failure = (e: unknown) => e instanceof Error ? e.message : "Chưa lưu được. Vui lòng thử lại.";

export function AdminPayment({round, shops, orders, payment, mutate, posting, onCopy}:{round:Round;shops:Shop[];orders:Order[];payment:PaymentView;mutate:Mutate;posting:boolean;onCopy:(text:string)=>void}) {
  const [finalTotal, setFinalTotal] = useState(String(payment.finalTotal ?? 0));
  const [qrImage, setQrImage] = useState(payment.qrImage), [bankName, setBankName] = useState(payment.bankName);
  const [accountNumber, setAccountNumber] = useState(payment.accountNumber), [accountHolder, setAccountHolder] = useState(payment.accountHolder), [note, setNote] = useState(payment.note);
  const [uploading, setUploading] = useState(false), [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const total = Number(finalTotal), valid = finalTotal !== "" && Number.isSafeInteger(total) && total >= 0 && total <= 1000000000;
  const recipients = previewRecipients(payment.recipients, valid ? total : (payment.finalTotal ?? 0));
  const subtotal = payment.subtotal ?? 0, reduction = subtotal - total;
  const busy = posting || uploading, opened = payment.status === "open", editable = !opened && round.status !== "open" && recipients.length > 0;
  const dirty = total !== payment.finalTotal || qrImage !== payment.qrImage || bankName !== payment.bankName || accountNumber !== payment.accountNumber || accountHolder !== payment.accountHolder || note !== payment.note;
  async function upload(file?: File) {
    if (!file) return;
    setError("");
    if (file.size > 8 * 1024 * 1024) {setError("Chọn ảnh QR JPG, PNG hoặc WebP dưới 8 MB.");return;}
    setUploading(true);
    try {
      const form = new FormData(); form.append("file", file); form.append("purpose", "payment");
      const res = await fetch("/api/uploads", {method:"POST", body:form}), body = await res.json() as {id:string;error?:string};
      if (!res.ok) throw new Error(body.error || "Chưa tải được ảnh QR.");
      setQrImage(body.id);
    } catch (e) {setError(failure(e));} finally {setUploading(false); if (fileInput.current) fileInput.current.value = "";}
  }
  async function save(open = false) {
    setError("");
    if (!valid) {setError("Nhập tổng bill bằng số nguyên đồng, ví dụ 270000.");return;}
    if (open && total > 0 && !qrImage) {setError("Thêm ảnh QR ngân hàng trước khi mở thanh toán nhé.");return;}
    try {
      await mutate({action:"savePayment", roundId:round.id, version:payment.version, invitationVersion:round.invitation?.version || 0, finalTotal:total, qrImage, bankName, accountNumber, accountHolder, note, open}, open ? "Đã mở thanh toán. Team có thể xem QR trong Đơn của tui." : "Đã lưu bill và cách chia tiền.");
    } catch (e) {setError(failure(e));}
  }
  async function action(payload: Record<string, unknown>, message: string) {
    setError(""); try {await mutate({...payload, roundId:round.id, version:payment.version, invitationVersion:round.invitation?.version || 0}, message);} catch (e) {setError(failure(e));}
  }
  return <section className="payment-admin" aria-labelledby="payment-heading">
    <div className="payment-title"><div><span className="eyebrow">CHỐT BILL · CHIA TIỀN</span><h2 id="payment-heading">Nhẹ bill, <em>vui cả team.</em></h2><p>Nhập tiền thực trả cho quán. Khuyến mãi được chia đều theo người nhận.</p></div><span className={"status-pill " + (opened ? "" : "closed")}><CreditCard size={14}/>{opened ? "Đang mở thanh toán" : payment.status === "paused" ? "Tạm đóng thanh toán" : "Chưa mở thanh toán"}</span></div>
    {round.status === "open" && <p className="info-banner">Bấm <strong>Chốt đợt này</strong> ở trên để cố định danh sách, rồi nhập bill cuối cùng.</p>}
    <div className="payment-editor">
      <div className="form-stack">
        <label className="field">Tổng bill cuối cùng (đ)<input type="number" inputMode="numeric" min="0" max="1000000000" step="1" value={finalTotal} disabled={!editable || busy || payment.locked} onChange={e=>setFinalTotal(e.target.value)} aria-describedby="bill-help"/></label>
        <p className="helper" id="bill-help">Tiền thực trả sau khuyến mãi, gồm phí giao hàng nếu có. Ví dụ: 270000.</p>
        <div className="payment-math"><div><span>Tiền món ban đầu</span><b>{money(subtotal)}</b></div><div><span>{reduction >= 0 ? "Khuyến mãi cả team" : "Phụ phí chia đều"}</span><b className={reduction >= 0 ? "discount-amount" : ""}>{valid ? (reduction >= 0 ? "−" : "+") + money(Math.abs(reduction)) : "—"}</b></div><div><span>{recipients.length} người nhận · cần thu</span><strong>{valid ? money(total) : "—"}</strong></div></div>
        <p className="helper">Cùng tên trên cùng trình duyệt được gộp một người. Tiền làm tròn đến 1đ; nếu giảm vượt tiền món, phần dư chia tiếp cho người còn lại.</p>
        {payment.locked && <p className="helper">Bill đã mở thanh toán nên số tiền được cố định để đối soát. Tạm đóng nếu cần đổi QR hoặc thông tin ngân hàng.</p>}
      </div>
      <div className="payment-bank form-stack">
        <div className="payment-qr-upload"><div className="payment-qr-preview">{qrImage ? <img src={"/api/payment-qr/"+qrImage} alt="Mã QR ngân hàng của quản lý"/> : <div><QrCode size={40}/><span>QR ngân hàng của bạn</span></div>}</div><div><h3>Nhận tiền về tài khoản của bạn</h3><p>Chọn ảnh QR nhận tiền từ ứng dụng ngân hàng. Team chỉ thấy ảnh khi mở thanh toán.</p><input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Tải ảnh QR ngân hàng" disabled={!editable || busy} onChange={e=>upload(e.target.files?.[0])}/><button type="button" className="secondary" disabled={!editable || busy} onClick={()=>fileInput.current?.click()}>{uploading ? <LoaderCircle size={16} className="spin"/> : <Upload size={16}/>} {qrImage ? "Đổi ảnh QR" : "Thêm ảnh QR"}</button><small>JPG, PNG, WebP · tối đa 8 MB</small></div></div>
        <div className="form-two"><label className="field">Ngân hàng <span className="optional-label">(không bắt buộc)</span><input value={bankName} maxLength={80} disabled={!editable || busy} onChange={e=>setBankName(e.target.value)} placeholder="Tên ngân hàng"/></label><label className="field">Số tài khoản<input value={accountNumber} maxLength={50} disabled={!editable || busy} onChange={e=>setAccountNumber(e.target.value)} placeholder="Nhập để team dễ sao chép"/></label></div>
        <label className="field">Chủ tài khoản<input value={accountHolder} maxLength={100} disabled={!editable || busy} onChange={e=>setAccountHolder(e.target.value)} placeholder="Tên người nhận tiền"/></label>
        <label className="field">Lời nhắn cho team<textarea rows={2} value={note} maxLength={300} disabled={!editable || busy} onChange={e=>setNote(e.target.value)} placeholder="Ví dụ: Mọi người chuyển trước 11h giúp tui nha."/></label>
      </div>
    </div>
    <div className="payment-actions"><div className="action-buttons">{opened ? <button className="secondary" disabled={busy} onClick={()=>action({action:"setPaymentStatus",status:"paused"},"Đã tạm đóng thanh toán, QR được ẩn với team.")}>Tạm đóng thanh toán</button> : <><button className="secondary" disabled={!editable || busy || !valid || (!dirty && !!payment.version)} onClick={()=>save()}>Lưu bill</button><button className="primary" disabled={!editable || busy || !valid} onClick={()=>save(true)}><QrCode size={17}/>{payment.locked ? "Mở lại thanh toán" : "Mở thanh toán"}</button></>}</div><p className="helper">{opened ? "Team vào Đơn của tui → Thanh toán để xem tiền và QR." : "Xem lại số tiền từng người trước khi mở thanh toán."}</p></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {!!recipients.length && <details className="bill-breakdown"><summary>Xem cách chia bill · {recipients.length} người <span>{dirty ? "Có thay đổi chưa lưu" : ""}</span></summary><div className="payment-table-title"><h3>{dirty || !payment.version ? "Xem trước cách chia bill" : "Bill đã lưu"}</h3><button className="text-button" disabled={!valid || busy} onClick={()=>onCopy(billText(teamBill(round, shops, orders, recipients, dirty || !payment.version)))}><Copy size={15}/>Copy bill thanh toán</button></div><div className="bill-preview-list">{recipients.map(r=><div key={r.id}><div><strong>{r.name}</strong><small>Tiền món {money(r.subtotal)}{r.discount ? " · giảm "+money(r.discount) : r.surcharge ? " · phụ phí "+money(r.surcharge) : ""}</small></div><b>{valid?money(r.amount):"—"}</b></div>)}</div><p className="helper payment-manual-note">Xác nhận nhận tiền ở mục Đơn & đối soát sau khi kiểm tra ngân hàng.</p></details>}

  </section>;
}

export function GuestPayments({payments, rounds, mutate, posting}:{payments:PaymentView[];rounds:Round[];mutate:Mutate;posting:boolean}) {
  const [error, setError] = useState(""), [copied, setCopied] = useState("");
  async function copy(value: string) {try {await navigator.clipboard.writeText(value);setCopied("Đã copy: " + value);} catch {setCopied("Chọn và sao chép nội dung: " + value);}}
  async function report(payment: PaymentView, id: string) {setError("");try {await mutate({action:"reportPayment", roundId:payment.roundId, version:payment.version, invitationVersion:rounds.find(r=>r.id===payment.roundId)?.invitation?.version || 0, recipientId:id},"Đã báo chuyển tiền. Đang chờ quản lý xác nhận.");} catch(e) {setError(failure(e));}}
  if (!payments.length) return null;
  return <section className="guest-payments" aria-label="Thanh toán nước"><div className="payment-section-heading"><CreditCard size={22}/><h2>Thanh toán <em>nước nha.</em></h2></div>{[...payments].reverse().map(payment=>{
    const round = rounds.find(r=>r.id===payment.roundId), showQr = payment.status === "open" && payment.recipients.some(r=>r.amount > 0 && !r.paid);
    if (round?.invitation?.active) return <InvitedBill key={payment.roundId} round={round} payment={payment}/>;
    return <article className="guest-payment" key={payment.roundId}><div className="payment-title"><div><span className="eyebrow">{round?.title}</span><p>{payment.status === "open" ? "Bill đã chốt, khuyến mãi đã được chia cho team." : "Thanh toán đang tạm đóng. Chờ quản lý mở lại nhé."}</p></div><span className={"status-pill " + (payment.status === "open" ? "" : "closed")}>{payment.status === "open" ? "Đã mở thanh toán" : "Tạm đóng"}</span></div>
      <div className={"guest-payment-grid " + (showQr ? "with-qr" : "")}><div className="recipient-payments">{payment.recipients.map(r=><div className="recipient-payment" key={r.id}><div className="flex-between"><h3>{r.name}</h3><span className={"status-pill " + (r.paid || r.amount === 0 ? "" : "closed")}>{r.amount === 0 ? "Không cần chuyển" : r.paid ? "Đã nhận tiền" : r.reportedAt ? "Chờ xác nhận" : "Chưa thanh toán"}</span></div><div className="payment-math"><div><span>Tiền món · {r.orderIds.length} đơn</span><b>{money(r.subtotal)}</b></div>{!!r.discount && <div><span>Phần khuyến mãi của bạn</span><b className="discount-amount">−{money(r.discount)}</b></div>}{!!r.surcharge && <div><span>Phụ phí chia đều</span><b>+{money(r.surcharge)}</b></div>}<div><span>{r.paid ? "Đã thanh toán" : "Số tiền cần chuyển"}</span><strong>{money(r.amount)}</strong></div></div>
        {r.amount > 0 && !r.paid && payment.status === "open" && <><div className="transfer-reference"><span>Nội dung chuyển khoản</span><div><strong>{r.reference}</strong><button className="icon-button" aria-label={"Copy nội dung chuyển của " + r.name} onClick={()=>copy(r.reference)}><Copy size={16}/></button></div></div><div className="payment-person-actions"><button className="secondary" onClick={()=>copy(String(r.amount))}><Copy size={15}/>Copy số tiền</button><button className="primary" disabled={posting || !!r.reportedAt} onClick={()=>report(payment,r.id)}><Check size={16}/>{r.reportedAt ? "Đã báo chuyển" : "Tui đã chuyển"}</button></div><p className="helper">{r.reportedAt ? "Quản lý đang đối chiếu. Bạn không cần chuyển lại." : "Chuyển khoản xong rồi bấm báo để quản lý kiểm tra nhé."}</p></>}
        {r.amount === 0 && <p className="helper">Khuyến mãi đã đủ cho bill này. Bạn không cần chuyển khoản.</p>}
      </div>)}</div>{showQr && <aside className="guest-bank"><span className="eyebrow">QUÉT QR ĐỂ CHUYỂN KHOẢN</span>{payment.qrImage && <><img className="bank-qr" src={"/api/payment-qr/"+payment.qrImage+"?v="+payment.version} alt="QR nhận tiền của quản lý"/><a className="secondary" href={"/api/payment-qr/"+payment.qrImage} download={`${BRAND_NAME}-qr.png`}><Download size={15}/>Tải ảnh QR</a></>}<div className="bank-details">{payment.bankName && <strong>{payment.bankName}</strong>}{payment.accountHolder && <span>{payment.accountHolder}</span>}{payment.accountNumber && <button className="text-button" onClick={()=>copy(payment.accountNumber)}>{payment.accountNumber}<Copy size={15}/></button>}</div><p className="helper">QR dùng chung. Nhập đúng số tiền và nội dung của từng người bên cạnh trong ứng dụng ngân hàng.</p>{payment.note && <p className="bank-note">{payment.note}</p>}</aside>}</div>
    </article>;
  })}{error && <p className="form-error" role="alert">{error}</p>}{copied && <p className="helper" role="status">{copied}</p>}</section>;
}
