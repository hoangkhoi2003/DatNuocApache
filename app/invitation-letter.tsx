"use client";
import { useEffect, useId, useRef } from "react";
import { Heart, X } from "lucide-react";
import type { Invitation } from "../lib/model";

export function InvitationLetter({ invitation, onClose }: { invitation: Invitation; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    return () => { element.close(); document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  return <dialog ref={dialog} className="invitation-letter-dialog" aria-labelledby={titleId}
    onCancel={e => { e.preventDefault(); onClose(); }}
    onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="letter-scene">
      <div className="letter-envelope" aria-hidden="true"><div className="letter-flap"/><div className="letter-pocket"/><span className="letter-seal"><Heart size={20}/></span></div>
      <article className="letter-paper">
        <button className="icon-button letter-close" autoFocus onClick={onClose} aria-label="Đóng lời nhắn"><X size={21}/></button>
        <span className="letter-kicker"><Heart size={14}/> MỘT LỜI NHẮN GỬI TEAM</span>
        <h2 id={titleId}>Gửi cả nhà,</h2>
        <p className="letter-message">{invitation.message}</p>
        <div className="letter-signature"><span>Thân mến,</span><strong>{invitation.host}</strong></div>
        <div className="letter-footer"><span/>Một ly ngon, một chút quan tâm.<span/></div>
      </article>
    </div>
  </dialog>;
}
