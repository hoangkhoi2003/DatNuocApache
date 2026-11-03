"use client";
import { useRef, type PointerEvent } from "react";
import { Crop as CropIcon, Trash2 } from "lucide-react";
import { fullCrop, type Crop } from "../lib/menu-ocr";

export type ScanFile = { file: File; url: string; uploaded?: string; crop: Crop; columns: number; toppingOnly: boolean; enhance: boolean };
export function MenuScanSource({ item, disabled, onChange, onDelete }: {
  item: ScanFile; disabled: boolean; onChange: (value: Partial<ScanFile>) => void; onDelete: () => void;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!start.current || disabled) return;
    const p = point(event), x = Math.min(p.x, start.current.x), y = Math.min(p.y, start.current.y);
    if (Math.abs(p.x - start.current.x) < .01 || Math.abs(p.y - start.current.y) < .01) return;
    onChange({ crop: { x, y, width: Math.min(1 - x, Math.abs(p.x - start.current.x)), height: Math.min(1 - y, Math.abs(p.y - start.current.y)) } });
  };
  const updateCrop = (key: keyof Crop, percent: number) => {
    const crop = { ...item.crop, [key]: Math.max(key === "width" || key === "height" ? .01 : 0, Math.min(1, percent / 100)) };
    crop.x = Math.min(.99, crop.x); crop.y = Math.min(.99, crop.y);
    crop.width = Math.min(crop.width, 1 - crop.x); crop.height = Math.min(crop.height, 1 - crop.y);
    onChange({ crop });
  };
  return <article className="scan-source-card">
    <div className="scan-source-head"><strong>{item.file.name}</strong><button className="icon-button" disabled={disabled} aria-label={"Bỏ ảnh " + item.file.name} onClick={onDelete}><Trash2 size={16}/></button></div>
    <div className="crop-surface" role="group" aria-label={"Khoanh vùng ảnh " + item.file.name}
      onPointerDown={event => { if (disabled) return; start.current = point(event); event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={drag} onPointerUp={event => { drag(event); start.current = null; }}
      onPointerCancel={() => { start.current = null; }}>
      <img src={item.url} alt={"Menu gốc: " + item.file.name} draggable={false}/>
      <span className="crop-selection" style={{ left: item.crop.x * 100 + "%", top: item.crop.y * 100 + "%", width: item.crop.width * 100 + "%", height: item.crop.height * 100 + "%" }}>
        {Array.from({ length: Math.max(0, item.columns - 1) }, (_, i) => <i key={i} style={{ left: (i + 1) * 100 / item.columns + "%" }}/>)}
      </span>
    </div>
    <p className="helper"><CropIcon size={13}/> Kéo để khoanh vùng có cả tên và giá. Có thể khoanh riêng khu topping.</p>
    <div className="scan-source-actions"><button className="text-button" disabled={disabled} onClick={() => onChange({ crop: { ...fullCrop } })}>Chọn toàn ảnh</button><a href={item.url} target="_blank" rel="noreferrer">Mở ảnh lớn</a></div>
    <details><summary>Nhập vùng quét bằng số (%)</summary><div className="crop-fields">{(["x", "y", "width", "height"] as const).map((key, i) => <label key={key}>{["Từ trái", "Từ trên", "Rộng", "Cao"][i]}<input type="number" min={0} max={100} value={Math.round(item.crop[key] * 100)} disabled={disabled} onChange={e => updateCrop(key, Number(e.target.value))}/></label>)}</div></details>
    <div className="scan-options">
      <label className="field">Bố cục vùng quét<select value={item.columns} disabled={disabled} onChange={e => onChange({ columns: Number(e.target.value) })}><option value={0}>Tự nhận diện cột</option><option value={1}>Một cột</option><option value={2}>Hai cột đều nhau</option><option value={3}>Ba cột đều nhau</option></select></label>
      <label className="field">Nội dung<select value={item.toppingOnly ? "topping" : "auto"} disabled={disabled} onChange={e => onChange({ toppingOnly: e.target.value === "topping" })}><option value="auto">Món và khu topping</option><option value="topping">Chỉ topping</option></select></label>
    </div>
    <label className="check-row"><input type="checkbox" checked={item.enhance} disabled={disabled} onChange={e => onChange({ enhance: e.target.checked })}/>Tăng tương phản chữ trước khi quét</label>
  </article>;
}
