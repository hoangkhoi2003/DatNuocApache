"use client";
import { useState } from "react";
import { Check, Copy, Gift, Heart, Mail, Pencil, Sparkles } from "lucide-react";
import { money, type PaymentView, type PublicState, type Round } from "../lib/model";
import { paymentText } from "../lib/payments";
import { InvitationLetter } from "./invitation-letter";

export function InvitationBanner({round}:{round:Round}) {
  const [letterOpen, setLetterOpen] = useState(false);
  const invitation = round.invitation;
  if (!invitation?.active) return null;
  return <><section className="invitation-banner celebration-banner" aria-label="Đợt nước được mời">
    <div className="celebration-sparkles" aria-hidden="true">{Array.from({length:8},(_,i)=><i key={i}/>)}</div>
    <div className="celebration-gift" aria-hidden="true"><span/><Gift size={45} strokeWidth={1.2}/><Sparkles size={20}/></div>
    <div className="celebration-copy"><span className="eyebrow">HÔM NAY CÓ NGƯỜI THƯƠNG TEAM</span><h2><strong>{invitation.host}</strong><br/>mời cả nhà một ly!</h2><p>Cứ chọn món bạn thích. Chầu này đã có người lo.</p><span className="celebration-tag"><Check size={13}/>Được mời nước · Không cần thanh toán</span></div>
    {invitation.message.trim() ? <button className="invitation-open-letter" onClick={()=>setLetterOpen(true)} aria-haspopup="dialog"><span className="mini-envelope" aria-hidden="true"><Mail size={34} strokeWidth={1.2}/><Heart size={13}/></span><span>Có một lời nhắn gửi bạn<strong>Mở thư từ {invitation.host}</strong></span><span aria-hidden="true">↗</span></button> : <div className="celebration-thanks"><Heart size={24} strokeWidth={1.2}/><span>Một ly nước.<br/>Nhiều niềm vui.</span></div>}
  </section>{letterOpen && invitation.message.trim() && <InvitationLetter invitation={invitation} onClose={()=>setLetterOpen(false)}/>}</>;
}

export function InvitationManager({round,payment,posting,mutate}:{round:Round;payment:PaymentView;posting:boolean;mutate:(payload:Record<string,unknown>,message?:string)=>Promise<PublicState>}) {
  const invitation = round.invitation, active = !!invitation?.active;
  const [expanded,setExpanded] = useState(false), [host,setHost] = useState(invitation?.host || ""), [message,setMessage] = useState(invitation?.message || ""), [error,setError] = useState("");
  const earlier = payment.recipients.filter(r=>r.paid || r.reportedAt || r.receivedAmount);
  async function save(enabled:boolean) {
    setError("");
    if (enabled && !host.trim()) {setError("Điền tên người mời nước trước nha.");return;}
    try {await mutate({action:"setInvitation",roundId:round.id,invitationVersion:invitation?.version || 0,version:payment.version,active:enabled,host,message},enabled ? "Đã thông báo người mời và đóng thanh toán cho team." : "Đã bỏ chế độ mời. Thanh toán vẫn đóng cho đến khi bạn mở lại.");setExpanded(false);} catch(e) {setError(e instanceof Error?e.message:"Chưa cập nhật được. Thử lại nhé.");}
  }
  return <section className="invitation-manager" aria-label="Người mời nước"><div className="invitation-manager-heading"><span className="invitation-symbol"><Gift size={22}/></span><div><h3>{active ? "Đợt này có người mời nước" : "Hôm nay có người bao nước?"}</h3><p>{active ? "Thanh toán đã đóng. Team sẽ thấy tên người mời trên trang đặt nước và đơn cá nhân." : "Nhập tên người mời để thông báo cho team và ngừng thu tiền trong đợt này."}</p></div><button className="secondary" disabled={posting} onClick={()=>setExpanded(!expanded)}>{expanded ? "Thu gọn" : active ? <><Pencil size={15}/>Sửa lời mời</> : <><Gift size={15}/>Có người mời nước</>}</button></div>
    {active && <InvitationBanner round={round}/>}
    {expanded && <form className="invitation-form" onSubmit={e=>{e.preventDefault();save(true);}}><div className="form-two"><label className="field">Tên người mời<input value={host} required maxLength={80} disabled={posting} onChange={e=>setHost(e.target.value)} placeholder="Ví dụ: Anh Khôi / Chị trưởng phòng"/></label><label className="field">Lời nhắn cho team <span className="optional-label">(không bắt buộc)</span><textarea value={message} maxLength={300} rows={2} disabled={posting} onChange={e=>setMessage(e.target.value)} placeholder="Hôm nay mình mời, cả nhà chọn món nha!"/></label></div><p className="helper">Áp dụng cho toàn bộ đợt này, gồm cả đơn đặt thêm trước giờ chốt. Lịch sử đơn và các khoản đã báo chuyển vẫn được giữ.</p>{earlier.length>0 && <p className="invitation-reconcile">Có {earlier.length} người đã được ghi nhận hoặc báo chuyển tiền. Bạn cần đối chiếu và xử lý hoàn tiền riêng nếu đã nhận; web không tự hoàn tiền.</p>}<div className="action-buttons"><button className="primary" disabled={posting || !host.trim()}><Gift size={16}/>{active ? "Lưu tên & lời nhắn" : "Xác nhận mời & đóng thanh toán"}</button>{active && <button type="button" className="text-button" disabled={posting} onClick={()=>save(false)}>Bỏ chế độ mời</button>}</div>{active && <p className="helper">Bỏ chế độ mời chỉ đưa về chia bill. Bạn cần bấm Mở thanh toán riêng để thu tiền trở lại.</p>}</form>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}

export function InvitedBill({round,payment,admin=false,onCopy}:{round:Round;payment:PaymentView;admin?:boolean;onCopy?:(text:string)=>void}) {
  return <article className={admin?"invited-bill admin-invited-bill":"guest-payment invited-bill"}>
    {!admin && <><span className="eyebrow">{round.title}</span><InvitationBanner round={round}/></>}
    <div className="payment-table-title"><h3>{admin ? "Bill được mời" : "Những ly được mời của bạn"}</h3>{admin && onCopy && <button className="text-button" onClick={()=>onCopy(paymentText(round,payment.recipients))}><Copy size={15}/>Copy thông báo & bill</button>}</div>
    {admin && <div className="payment-math"><div><span>{payment.version ? "Bill quán đã lưu" : "Tiền món hiện tại"}</span><b>{money(payment.finalTotal ?? payment.subtotal ?? 0)}</b></div><div><span>Thu từ team</span><strong>0đ</strong></div></div>}
    <div className="invited-recipients">{payment.recipients.map(r=><div key={r.id} className="invited-recipient"><div className="flex-between"><div><strong>{r.name}</strong><small>{r.orderIds.length} đơn · tiền món {money(r.subtotal)}</small></div><span className="status-pill"><Gift size={13}/>Được mời · 0đ</span></div>{!!r.receivedAmount ? <p className="invitation-reconcile"><Check size={14}/>{admin ? "Đã xác nhận nhận trước đó: " : "Bạn đã được xác nhận thanh toán: "}{money(r.receivedAmount)}. {admin ? "Cần đối chiếu, xử lý hoàn tiền riêng nếu cần." : "Liên hệ quản lý để đối chiếu và nhận lại tiền nếu cần. Bạn không cần chuyển thêm."}</p> : (r.reportedAt || r.paid) && <p className="invitation-reconcile">{admin ? "Đã có thông tin chuyển tiền trước khi được mời. Kiểm tra ngân hàng để đối chiếu." : "Bạn đã báo chuyển trước khi đợt này được mời. Liên hệ quản lý để đối chiếu, không cần chuyển thêm."}</p>}</div>)}</div>
    {!payment.recipients.length && <p className="helper">Chưa có đơn. Các món được đặt trong đợt này sẽ được mời.</p>}
    <p className="helper">{admin ? "Giá món và bill quán được giữ để đối chiếu. QR và nút báo chuyển đã ẩn với team." : "Thanh toán đã đóng cho đợt được mời này. Chúc bạn ngon miệng!"}</p>
  </article>;
}
