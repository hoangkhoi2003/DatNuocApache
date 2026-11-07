"use client";

import { useState } from "react";
import { Check, LoaderCircle, Store } from "lucide-react";
import { itemShopId, roundRevision, roundShopIds, type Order, type Round, type Shop } from "../lib/model";
import { Modal } from "./ui";

function vietnamInput(value: string) {
  return new Date(new Date(value).getTime() + 7 * 3600000).toISOString().slice(0, 16);
}

export function RoundForm({ shops, initialShopId, round, orders = [], activeRoundId, onClose, onSave }: {
  shops: Shop[];
  initialShopId?: string;
  round?: Round;
  orders?: Order[];
  activeRoundId: string;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const tomorrow = new Date(Date.now() + 86400000 + 7 * 3600000).toISOString().slice(0, 10);
  const [shopIds, setShopIds] = useState(round ? roundShopIds(round) : [initialShopId || shops[0]?.id].filter(Boolean) as string[]);
  const [title, setTitle] = useState(round?.title || "Nước sáng cùng team");
  const [deadline, setDeadline] = useState(round ? vietnamInput(round.deadline) : tomorrow + "T09:00");
  const [delivery, setDelivery] = useState(round ? vietnamInput(round.delivery) : tomorrow + "T09:30");
  const [reopen, setReopen] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const usedShopIds = new Set(round ? orders.filter(order => order.roundId === round.id)
    .flatMap(order => order.items.map(item => itemShopId(item, round))) : []);
  const currentRound = !round || round.id === activeRoundId;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      await onSave({
        action: round ? "updateRound" : "createRound",
        ...(round ? { roundId: round.id, expectedRound: roundRevision(round), reopen } : {}),
        shopIds, title,
        deadline: new Date(deadline + ":00+07:00").toISOString(),
        delivery: new Date(delivery + ":00+07:00").toISOString(),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa lưu được đợt đặt.");
    } finally { setBusy(false); }
  }

  return <Modal title={round ? "Sửa giờ & quán trong đợt" : "Mở đợt đặt chung"}
    subtitle="Một đợt, nhiều quán. Team chọn món chung giỏ và cùng giờ chốt."
    onClose={() => { if (!busy) onClose(); }}>
    <form onSubmit={submit}>
      <div className="modal-body form-stack">
        <label className="field">Tên đợt đặt
          <input required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} disabled={busy}/>
        </label>
        <fieldset className="round-shop-picker">
          <legend>Quán mở trong đợt <span>{shopIds.length} quán đã chọn</span></legend>
          {shops.map(shop => <label className={"round-shop-choice " + (shopIds.includes(shop.id) ? "selected" : "")} key={shop.id}>
            <input type="checkbox" checked={shopIds.includes(shop.id)} disabled={busy || usedShopIds.has(shop.id)}
              onChange={e => setShopIds(ids => e.target.checked ? [...ids, shop.id] : ids.filter(id => id !== shop.id))}/>
            {shop.coverImage ? <img src={"/api/images/" + shop.coverImage} alt="" loading="lazy"/> : <Store size={24}/>}
            <span><strong>{shop.name}</strong><small>{usedShopIds.has(shop.id) ? "Đã có đơn trong đợt" : shop.items.length + " món"}</small></span>
            {shopIds.includes(shop.id) && <Check size={17}/>}
          </label>)}
          {!shops.length && <p className="helper">Thêm quán vào thư viện trước khi mở đợt.</p>}
        </fieldset>
        <div className="form-two">
          <label className="field">Chốt đơn lúc
            <input required type="datetime-local" value={deadline} disabled={busy} onChange={e => setDeadline(e.target.value)}/>
          </label>
          <label className="field">Dự kiến nhận lúc
            <input required type="datetime-local" value={delivery} min={deadline} disabled={busy} onChange={e => setDelivery(e.target.value)}/>
          </label>
        </div>
        {round?.status === "closed" && currentRound && <label className="check-row">
          <input type="checkbox" checked={reopen} disabled={busy} onChange={e => setReopen(e.target.checked)}/>Mở lại nhận đơn đến giờ chốt mới
        </label>}
        <p className="helper">Giờ Việt Nam (UTC+7). Mọi quán trong đợt dùng chung giờ chốt và một bill tổng cho team.</p>
        {round?.status === "open" && currentRound && <p className="helper">Lưu giờ chốt trong tương lai sẽ tiếp tục nhận đơn cho đợt này.</p>}
        {round?.status === "closed" && !reopen && <p className="helper">Đợt đã chốt. Thay đổi thời gian sẽ được lưu với trạng thái đã chốt.</p>}
        {!round && <p className="helper">Muốn thêm quán vào đợt đang có đơn? Mở “Sửa giờ & quán” ở đợt hiện tại.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
      <div className="modal-foot">
        <button className="secondary" type="button" onClick={onClose} disabled={busy}>Để sau</button>
        <button className="primary" disabled={busy || !shopIds.length}>
          {busy ? <LoaderCircle size={17} className="spin"/> : <Check size={17}/>}
          {round ? "Lưu thay đổi" : "Mở đợt đặt chung"}
        </button>
      </div>
    </form>
  </Modal>;
}
