"use client";
import { useId, useRef } from "react";
import { AlertCircle, ImagePlus, Plus, Trash2 } from "lucide-react";
import { categories, type DraftDrink } from "../lib/menu-parser";
import { drinkCategories, foodCategories, itemKind, type Variant, type ItemKind } from "../lib/model";

export function MenuReviewRow({ row, onChange, onDelete, sharedToppings, imagePreview, onImage, sugarDefault = true }: {
  row: DraftDrink; onChange: (value: Partial<DraftDrink>) => void; onDelete: () => void; sharedToppings: Variant[];
  imagePreview?: string; onImage: (file?: File) => void;
  sugarDefault?: boolean;
}) {
  const topping = row.category === "Topping", food = itemKind(row) === "food";
  const categoryId = useId(), fileInput = useRef<HTMLInputElement>(null);
  const image = imagePreview || (row.image ? "/api/images/" + row.image : "");
  const suggestions = food ? foodCategories : drinkCategories;
  function changeKind(kind: ItemKind) {
    const category = kind === "food" ? "Ăn vặt" : "Đồ uống khác";
    onChange({kind, category, variants: row.variants.map(v => v.name === "Tiêu chuẩn" || v.name === "1 phần" ? {...v, name: kind === "food" ? "1 phần" : "Tiêu chuẩn"} : v)});
  }
  return <article className={"review-row " + (!row.selected ? "excluded " : "") + (row.needsReview && !row.confirmed ? "needs-review" : "")}>
    <div className="review-name">
      <input type="checkbox" checked={row.selected} onChange={e => onChange({ selected: e.target.checked })} aria-label={"Giữ " + row.name}/>
      <input aria-label={topping ? "Tên topping" : "Tên món"} value={row.name} maxLength={120} placeholder={topping ? "Tên topping" : "Tên món"} onChange={e => onChange({ name: e.target.value })}/>
      <button className="icon-button" aria-label={"Xóa " + row.name} onClick={onDelete}><Trash2 size={15}/></button>
    </div>
    {!topping && <>
      <div className="item-editor-classification">
        <label className="field">Nhóm món<select value={food ? "food" : "drink"} aria-label={"Nhóm món của " + row.name} onChange={e => changeKind(e.target.value as ItemKind)}><option value="drink">Đồ uống</option><option value="food">Đồ ăn</option></select></label>
        <label className="field">Danh mục<input list={categoryId} aria-label={"Danh mục của " + row.name} value={row.category} maxLength={60} placeholder={food ? "Bánh tráng, Ăn vặt…" : "Trà sữa, Cà phê…"} onChange={e => {
          const category = e.target.value;
          const known = categories.includes(category) && category !== "Khác" && category !== "Topping";
          onChange({category, ...(known ? {kind: itemKind({category})} : {})});
        }}/><datalist id={categoryId}>{suggestions.map(c => <option key={c} value={c}/>)}</datalist></label>
      </div>
      {!food && <label className="check-row"><input type="checkbox" checked={row.sugarAdjustable ?? sugarDefault}
        onChange={e => onChange({sugarAdjustable:e.target.checked})}/>Cho chọn lượng đường</label>}
      <div className="item-photo-editor">
        <button className="item-photo-preview" aria-label={"Chọn ảnh cho " + (row.name || "món")} onClick={() => fileInput.current?.click()}>{image ? <img src={image} alt={row.name || "Ảnh món"}/> : <ImagePlus size={26}/>}</button>
        <div><strong>Ảnh riêng của món</strong><p>Không bắt buộc · JPG, PNG, WebP · tối đa 8 MB</p><div className="item-photo-actions"><button className="text-button" onClick={() => fileInput.current?.click()}>{image ? "Đổi ảnh" : "Tải ảnh món"}</button>{image && <button className="text-button danger" onClick={() => onImage()}>Bỏ ảnh</button>}</div></div>
        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label={"Tải ảnh cho " + (row.name || "món")} onChange={e => { const file = e.target.files?.[0]; if (file) onImage(file); e.target.value = ""; }}/>
      </div>
    </>}
    {row.variants.map((v, j) => <div className="variant-row" key={j}>
      <input aria-label={(food ? "Phần / loại " : "Size ") + (j + 1) + " của " + row.name} value={v.name} placeholder={food ? "1 phần / Hộp lớn" : "Size"} onChange={e => onChange({ variants: row.variants.map((x, n) => n === j ? { ...x, name: e.target.value } : x) })}/>
      <div><input aria-label={"Giá " + (j + 1) + " của " + row.name} type="number" min="0" max="2000000" step="500" value={Number.isFinite(v.price) ? v.price : ""} placeholder="Nhập giá" onChange={e => onChange({ variants: row.variants.map((x, n) => n === j ? { ...x, price: e.target.value === "" ? NaN : Number(e.target.value) } : x) })}/><span>đ</span></div>
      <button className="icon-button" aria-label="Xóa mức giá" disabled={row.variants.length === 1} onClick={() => onChange({ variants: row.variants.filter((_, n) => n !== j) })}><Trash2 size={13}/></button>
    </div>)}
    <button className="text-button" disabled={row.variants.length >= 20} onClick={() => onChange({ variants: [...row.variants, { name: "", price: NaN }] })}><Plus size={13}/>{food ? "Thêm phần / loại" : "Thêm size"}</button>
    {!topping && <label className="field review-description">Mô tả / thành phần đã bao gồm<textarea rows={2} maxLength={300} value={row.description} placeholder={food ? "Ví dụ: Có trứng cút, khô bò; ghi chú độ cay khi đặt" : "Ví dụ: Đã bao gồm trân châu trắng và thạch dừa"} onChange={e => onChange({ description: e.target.value })}/></label>}
    {row.review && <p className="review-note"><AlertCircle size={14}/>{row.review}</p>}
    {row.source && <p className="ocr-source">{row.source}</p>}
    {row.needsReview && row.selected && <label className="check-row row-confirm"><input type="checkbox" checked={!!row.confirmed} onChange={e => onChange({ confirmed: e.target.checked })}/>Đã kiểm tra riêng tên, size / phần và giá dòng này</label>}
    {!topping && <details className="topping-details"><summary>{food ? "Món thêm / topping" : "Topping áp dụng cho món"} ({row.toppings.length})</summary>
      {!!sharedToppings.length && <button className="text-button" onClick={() => onChange({ toppings: sharedToppings.map(t => ({ ...t })) })}>Dùng bảng topping chung cho món này</button>}
      {row.toppings.map((t, j) => <div className="variant-row" key={j}>
        <input aria-label={"Tên topping của " + row.name} value={t.name} onChange={e => onChange({ toppings: row.toppings.map((v, n) => n === j ? { ...v, name: e.target.value } : v) })}/>
        <input aria-label={"Giá topping của " + row.name} type="number" min="0" max="2000000" value={Number.isFinite(t.price) ? t.price : ""} onChange={e => onChange({ toppings: row.toppings.map((v, n) => n === j ? { ...v, price: e.target.value === "" ? NaN : Number(e.target.value) } : v) })}/>
        <button className="icon-button" aria-label="Xóa topping khỏi món" onClick={() => onChange({ toppings: row.toppings.filter((_, n) => n !== j) })}><Trash2 size={13}/></button>
      </div>)}
      <button className="text-button" disabled={row.toppings.length >= 20} onClick={() => onChange({ toppings: [...row.toppings, { name: "", price: NaN }] })}><Plus size={13}/>Thêm topping riêng</button>
    </details>}
  </article>;
}
