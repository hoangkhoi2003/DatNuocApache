"use client";
import { useEffect, useMemo, useState } from "react";
import { Download, LoaderCircle } from "lucide-react";
import { normalize, type Order, type Round, type Shop, type PaymentView } from "../lib/model";
import { layoutOrderImage } from "../lib/order-image";
import { renderBillPng } from "../lib/bill-png";
import { Modal } from "./ui";
import { exportOrderSummary, type ExportAudience, type ExportSummary } from "../lib/order-export";

type Props = {
  round: Round; shop: Shop; shops?: Shop[]; orders: Order[]; payment?: PaymentView;
  initialAudience?: ExportAudience; onClose: () => void;
};

export function ExportOrderImage({ round, shop, shops, orders, payment, initialAudience = "shop", onClose }: Props) {
  const [audience, setAudience] = useState(initialAudience);
  const [shopId, setShopId] = useState(shop.id);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ summary: ExportSummary; url?: string; error?: string }>();
  const availableShops = useMemo(() => shops || [shop], [shops, shop]);
  const selectedShop = availableShops.find(s => s.id === shopId) || shop;
  const summary = useMemo(() => exportOrderSummary(round, selectedShop, orders, payment, audience, availableShops),
    [round, selectedShop, orders, payment, audience, availableShops]);
  const current = result?.summary === summary ? result : undefined;

  useEffect(() => {
    const controller = new AbortController();
    const canvas = document.createElement("canvas");
    let url = "";
    let qrBitmap: ImageBitmap | undefined;
    async function render() {
      try {
        if (!summary.sections.some(section => section.rows.length)) throw new Error("Chưa có món để xuất ảnh.");
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Thiết bị chưa hỗ trợ tạo ảnh.");
        if (summary.paymentQr) {
          const response = await fetch(summary.paymentQr.url, {signal:controller.signal, credentials:"same-origin", cache:"no-store"});
          if (!response.ok) throw new Error("Không tải được QR. Kiểm tra đăng nhập và ảnh QR đã lưu rồi thử lại.");
          try { qrBitmap = await createImageBitmap(await response.blob()); }
          catch { throw new Error("Ảnh QR không đọc được. Tải lại ảnh QR trong Bill & thanh toán."); }
          controller.signal.throwIfAborted();
        }
        const image = layoutOrderImage(summary, ctx, qrBitmap ? {source:qrBitmap, width:qrBitmap.width, height:qrBitmap.height} : undefined);
        const blob = await renderBillPng(canvas, image, controller.signal);
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(blob);
          setResult({ summary, url });
        }
      } catch (error) {
        if (!controller.signal.aborted) setResult({ summary, error: error instanceof Error ? error.message : "Chưa tạo được ảnh." });
      } finally {
        qrBitmap?.close();
        canvas.width = 0; canvas.height = 0;
      }
    }
    void render();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [summary, attempt]);

  const fileDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(round.delivery));
  const shopExport = audience === "shop";
  const filename = shopExport ? "APACHE-2-" + normalize(selectedShop.name).replace(/[^a-z0-9]+/g, "-") : "bill-team";
  return <Modal title={shopExport ? "Ảnh đơn gửi quán" : "Ảnh bill team"} onClose={onClose} wide>
    <div className="order-image-body">
      <div className="import-tabs" role="group" aria-label="Loại ảnh">
        <button aria-pressed={shopExport} className={shopExport ? "active" : ""} onClick={() => setAudience("shop")}>Đơn gửi quán</button>
        <button aria-pressed={!shopExport} className={shopExport ? "" : "active"} onClick={() => setAudience("team")}>Bill team</button>
      </div>
      {shopExport && availableShops.length > 1 && <label className="field shop-export-select">Xuất đơn cho quán
        <select value={selectedShop.id} onChange={e => setShopId(e.target.value)}>
          {availableShops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>}
      {!shopExport && !summary.paymentQr && summary.sections.some(section => (section.total || 0) > 0) &&
        <p className="helper">Lưu ảnh QR và mở thanh toán trong mục Bill & thanh toán để kèm QR vào ảnh bill.</p>}
      {current?.error ? <div><p className="login-error" role="alert">{current.error}</p>
        <button className="secondary" onClick={() => {setResult(undefined);setAttempt(value => value + 1);}}>Thử tạo ảnh lại</button></div> :
        <div className="order-image-preview long-image" aria-busy={!current}>
          {current?.url ? <img src={current.url} alt={shopExport ? "Đơn APACHE 2 gửi " + selectedShop.name : "Bill món và tổng tiền từng người"}/> :
            <div className="image-loading" role="status"><LoaderCircle className="spin" size={25}/>Đang tạo ảnh…</div>}
        </div>}
    </div>
    <div className="modal-foot image-export-foot">
      {current?.url ? <a className="primary" href={current.url} download={filename + "-" + fileDate + ".png"}><Download size={17}/>Tải ảnh PNG</a> :
        <button className="primary" disabled><Download size={17}/>Tải ảnh PNG</button>}
    </div>
  </Modal>;
}
