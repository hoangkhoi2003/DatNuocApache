"use client";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, LoaderCircle } from "lucide-react";
import { normalize, type Order, type Round, type Shop, type PaymentView } from "../lib/model";
import { drawOrderImage, layoutOrderImages, type OrderImagePage, type OrderImageMode } from "../lib/order-image";
import { Modal } from "./ui";
import { exportOrderSummary, type ExportAudience } from "../lib/order-export";

export function ExportOrderImage({ round, shop, shops, orders, payment, initialAudience = "shop", onClose }: { round: Round; shop: Shop; shops?: Shop[]; orders: Order[]; payment?: PaymentView; initialAudience?: ExportAudience; onClose: () => void }) {
  const [audience, setAudience] = useState<ExportAudience>(initialAudience), [pageIndex, setPageIndex] = useState(0), [pages, setPages] = useState<OrderImagePage[]>([]);
  const [url, setUrl] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(true);
  const [mode, setMode] = useState<OrderImageMode>("single");
  const [shopId, setShopId] = useState(shop.id);
  const availableShops = useMemo(() => shops || [shop], [shops, shop]);
  const selectedShop = availableShops.find(s => s.id === shopId) || shop;
  const summary = useMemo(() => exportOrderSummary(round, selectedShop, orders, payment, audience, availableShops), [round, selectedShop, orders, payment, audience, availableShops]);
  useEffect(() => {
    let cancelled = false, objectUrl = "";
    const canvas = document.createElement("canvas");
    setBusy(true); setUrl(""); setError(""); setPages([]);
    try {
      if (!summary.cups) throw new Error("Quán này chưa có món trong đợt để xuất ảnh.");
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Không tạo được ảnh trên thiết bị này. Hãy dùng Copy đơn.");
      const result = layoutOrderImages(summary, ctx, mode);
      setPages(result);
      const selected = Math.min(pageIndex, result.length - 1);
      drawOrderImage(canvas, result[selected], selected, result.length);
      canvas.toBlob(blob => {
        if (cancelled) return;
        if (!blob) { setError("Không tạo được ảnh dài trên thiết bị này. Chọn Chia trang hoặc dùng Copy đơn."); setBusy(false); return; }
        objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); setBusy(false);
      }, "image/png");
    } catch (e) { setError(e instanceof Error ? e.message : "Không tạo được ảnh. Thử Chia trang hoặc Copy đơn."); setBusy(false); }
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); canvas.width = 0; canvas.height = 0; };
  }, [summary, mode, pageIndex]);
  const fileDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(round.delivery));
  return <Modal title={audience === "shop" ? "Ảnh đơn gửi quán · APACHE 2" : "Ảnh bill chi tiết cho team"} subtitle="Hai bản riêng: quán xem món cần chuẩn bị, team xem bill cần thanh toán." onClose={onClose} wide>
    <div className="order-image-body">
      <div className="import-tabs" role="group" aria-label="Loại ảnh xuất"><button aria-pressed={audience === "shop"} className={audience === "shop" ? "active" : ""} onClick={() => {setAudience("shop");setPageIndex(0);}}>Đơn gửi quán</button><button aria-pressed={audience === "team"} className={audience === "team" ? "active" : ""} onClick={() => {setAudience("team");setPageIndex(0);}}>Bill chi tiết cho team</button></div>
      {audience === "shop" && availableShops.length > 1 && <label className="field shop-export-select">Xuất đơn cho quán<select value={selectedShop.id} onChange={e => {setShopId(e.target.value);setPageIndex(0);}}>{availableShops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
      <p className="helper">{audience === "shop" ? "APACHE 2 · Tên người đặt, món và số lượng. Chỉ giữ yêu cầu khác mặc định; không có giá tiền hoặc tên website." : "Chi tiết từng người: món, tùy chọn, tiền món, khuyến mãi / phụ phí và số tiền cuối cùng. Đợt được mời sẽ ghi 0đ cần chuyển."} Nội dung lấy tại lúc mở; đóng và mở lại để cập nhật đơn mới.</p>
      <div className="export-layout-options" role="group" aria-label="Bố cục ảnh xuất"><span>Xuất thành</span><button aria-pressed={mode === "single"} onClick={() => {setMode("single");setPageIndex(0);}}>Một ảnh dài</button><button aria-pressed={mode === "pages"} onClick={() => {setMode("pages");setPageIndex(0);}}>Chia trang</button></div>
      {error && <p className="login-error" role="alert">{error}</p>}
      <div className={"order-image-preview" + (mode === "single" ? " long-image" : "")} aria-busy={busy}>{busy ? <div className="image-loading" role="status"><LoaderCircle className="spin" size={25}/>Đang tạo ảnh…</div> : url && <img src={url} alt={"Đơn " + (audience === "team" ? "bill cho team" : "gửi quán APACHE 2") + " · trang " + (pageIndex + 1)}/>}</div>
      {pages.length > 1 && <div className="gallery-navigation"><button className="secondary" disabled={busy || pageIndex === 0} onClick={() => setPageIndex(i => i - 1)}><ChevronLeft size={16}/>Trang trước</button><span aria-live="polite">{pageIndex + 1} / {pages.length}</span><button className="secondary" disabled={busy || pageIndex === pages.length - 1} onClick={() => setPageIndex(i => i + 1)}>Trang sau<ChevronRight size={16}/></button></div>}
    </div>
    <div className="modal-foot image-export-foot"><p>{mode === "single" ? "Toàn bộ đơn trong một ảnh dài, giữ nguyên cỡ chữ. Kéo xem và tải một lần." : pages.length > 1 ? "Đơn dài được chia thành " + pages.length + " ảnh. Tải từng trang để gửi đủ đơn." : audience === "shop" ? "Ảnh PNG chỉ có món, người đặt và số lượng." : "Ảnh PNG đầy đủ chi tiết bill của từng người."}</p>{!busy && url ? <a className="primary" href={url} download={(audience === "shop" ? "APACHE-2-"+normalize(selectedShop.name).replace(/[^a-z0-9]+/g,"-")+"-" : "bill-chi-tiet-team-") + fileDate + (mode === "single" ? "-day-du" : "-" + (pageIndex + 1)) + ".png"}><Download size={17}/>Tải ảnh{pages.length > 1 ? " trang " + (pageIndex + 1) : " PNG"}</a> : <button className="primary" disabled><Download size={17}/>Tải ảnh PNG</button>}</div>
  </Modal>;
}
