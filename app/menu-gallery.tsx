"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, ExternalLink, Trash2, ZoomIn, ZoomOut, LoaderCircle, Check } from "lucide-react";
import { MAX_MENU_IMAGES, type Shop } from "../lib/model";
import { Empty, Modal } from "./ui";

type Photo = { key: string; url: string; id?: string; file?: File };
export function MenuGallery({ shop, admin, onClose, onSave }: { shop: Shop; admin: boolean; onClose: () => void; onSave: (images: string[], expected: string[]) => Promise<void> }) {
  const [photos, setPhotos] = useState<Photo[]>(() => shop.images.map(id => ({ key: id, id, url: "/api/images/" + id })));
  const [index, setIndex] = useState(0), [zoom, setZoom] = useState(false), [busy, setBusy] = useState(false), [dirty, setDirty] = useState(false);
  const [error, setError] = useState(""), [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null), urls = useRef<string[]>([]), expected = useRef([...shop.images]);
  const current = photos[index];
  useEffect(() => () => { urls.current.forEach(url => URL.revokeObjectURL(url)); }, []);
  function choose(next: number) { setIndex(Math.max(0, Math.min(photos.length - 1, next))); setZoom(false); }
  function add(files: File[]) {
    if (!files.length || busy || !admin) return;
    setError(""); setMessage("");
    if (photos.length + files.length > MAX_MENU_IMAGES) { setError("Mỗi quán tối đa " + MAX_MENU_IMAGES + " ảnh menu. Bạn đang có " + photos.length + " ảnh."); return; }
    if (files.some(file => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024)) { setError("Chọn ảnh JPG, PNG hoặc WebP, tối đa 8 MB mỗi ảnh."); return; }
    const added = files.map(file => { const url = URL.createObjectURL(file); urls.current.push(url); return { key: crypto.randomUUID(), url, file }; });
    setIndex(photos.length); setPhotos(old => [...old, ...added]); setZoom(false); setDirty(true);
  }
  async function save() {
    setBusy(true); setError(""); setMessage("");
    try {
      const images: string[] = [];
      for (const [n, photo] of photos.entries()) {
        if (!photo.id) {
          setMessage("Đang lưu ảnh " + (n + 1) + "/" + photos.length + "…");
          const form = new FormData(); form.set("file", photo.file!);
          const res = await fetch("/api/uploads", { method: "POST", body: form });
          const result = await res.json() as { id: string; error?: string };
          if (!res.ok) throw new Error(result.error || "Không tải được ảnh.");
          photo.id = result.id;
        }
        images.push(photo.id);
      }
      await onSave(images, expected.current);
      expected.current = [...images]; setDirty(false); setMessage("Đã lưu " + images.length + " ảnh menu.");
      setPhotos(images.map(id => ({ key: id, id, url: "/api/images/" + id })));
    } catch (e) { setError(e instanceof Error ? e.message : "Chưa lưu được ảnh. Thử lại nhé."); setMessage(""); }
    finally { setBusy(false); }
  }
  return <Modal title={"Menu gốc · " + shop.name} subtitle="Chọn ảnh nhỏ bên dưới để xem từng trang menu." onClose={() => { if (!busy) onClose(); }} wide>
    <div className="menu-gallery" onKeyDown={e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); choose(index + (e.key === "ArrowRight" ? 1 : -1)); } }}>
      <div className="gallery-toolbar"><span aria-live="polite">{photos.length ? "Ảnh " + (index + 1) + " / " + photos.length : "Chưa có ảnh"}</span><div>{current && <><button className="outline-button" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? <ZoomOut size={16}/> : <ZoomIn size={16}/>} {zoom ? "Vừa khung" : "Phóng to"}</button><a className="outline-button" href={current.url} target="_blank" rel="noreferrer"><ExternalLink size={15}/>Mở ảnh gốc</a></>}{admin && <button className="secondary" disabled={busy || photos.length >= MAX_MENU_IMAGES} onClick={() => input.current?.click()}><ImagePlus size={16}/>Thêm nhiều ảnh</button>}</div></div>
      <input ref={input} hidden type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={e => { add(Array.from(e.target.files || [])); e.target.value = ""; }}/>
      {error && <p className="login-error" role="alert">{error}</p>}
      {current ? <>
        <div className={"gallery-stage " + (zoom ? "zoomed" : "")} key={current.key}><img src={current.url} alt={"Menu " + shop.name + " · ảnh " + (index + 1)}/></div>
        <div className="gallery-navigation"><button className="secondary" disabled={index <= 0} onClick={() => choose(index - 1)}><ChevronLeft size={16}/>Ảnh trước</button>{admin && <button className="text-button danger" disabled={busy} onClick={() => { setPhotos(old => old.filter(p => p.key !== current.key)); setIndex(Math.max(0, Math.min(index, photos.length - 2))); setDirty(true); setMessage(""); }}><Trash2 size={15}/>Bỏ ảnh này</button>}<button className="secondary" disabled={index >= photos.length - 1} onClick={() => choose(index + 1)}>Ảnh sau<ChevronRight size={16}/></button></div>
        <div className="gallery-thumbnails" role="group" aria-label="Các trang menu">{photos.map((photo, n) => <button key={photo.key} className={n === index ? "selected" : ""} aria-pressed={n === index} aria-label={"Xem ảnh menu " + (n + 1)} onClick={() => choose(n)}><img src={photo.url} alt="" loading="lazy"/><span>{n + 1}</span></button>)}</div>
      </> : <Empty title="Chưa có ảnh menu gốc" text={admin ? "Bấm Thêm nhiều ảnh để chọn các trang menu từ thiết bị." : "Người quản lý sẽ cập nhật ảnh menu của quán."}/>}
      {message && <p className="gallery-message" role="status">{message}</p>}
    </div>
    {admin && <div className="modal-foot gallery-foot"><p>Chọn nhiều ảnh cùng lúc · tối đa {MAX_MENU_IMAGES} ảnh, 8 MB/ảnh.<br/>{dirty ? "Các thay đổi chưa lưu." : "Ảnh menu được lưu riêng với ảnh đại diện quán."}</p><button className="primary" disabled={busy || !dirty} onClick={save}>{busy ? <LoaderCircle className="spin" size={17}/> : <Check size={17}/>} {busy ? "Đang lưu…" : "Lưu bộ ảnh"}</button></div>}
  </Modal>;
}
