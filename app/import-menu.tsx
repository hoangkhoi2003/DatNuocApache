"use client";
import { useEffect, useRef, useState } from "react";
import { ScanLine, Plus, Trash2, ImagePlus, LoaderCircle, Check, AlertCircle, FileImage } from "lucide-react";
import { Modal } from "./ui";
import { MenuScanSource, type ScanFile } from "./menu-scan-source";
import { MenuReviewRow } from "./menu-review-row";
import { MenuTxtSource } from "./menu-txt-source";
import { mergeMenuTxt, type MenuTxtResult } from "../lib/menu-txt";
import { MAX_MENU_IMAGES, artFor, itemKind, normalize, sugarSettingsRevision, type Shop, type Variant } from "../lib/model";
import { mergeDraftRows, parseMenuLines, toppingVariants, type DraftDrink } from "../lib/menu-parser";
import { columnCrops, fullCrop, linesFromTSV, ocrLanguage, ocrModelOptions, prepareOCRImage, restoreOCRSpaces, type OCRData } from "../lib/menu-ocr";

type OCRWorker = {
  recognize: (image: HTMLCanvasElement, options: Record<string, unknown>, output: Record<string, boolean>) => Promise<{ data: OCRData }>;
  setParameters: (params: Record<string, string>) => Promise<unknown>;
  terminate: () => Promise<unknown>;
};
declare global { interface Window { Tesseract?: { createWorker: (lang: string, mode: number, options: Record<string, unknown>) => Promise<OCRWorker> }; } }
let enginePromise: Promise<void> | null = null;
async function loadOCR() {
  if (window.Tesseract) return;
  if (!enginePromise) enginePromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js"; script.async = true;
    script.onload = () => { if (window.Tesseract) resolve(); else { enginePromise = null; reject(new Error("Bộ đọc ảnh chưa sẵn sàng. Thử lại nhé.")); } };
    script.onerror = () => { enginePromise = null; script.remove(); reject(new Error("Không tải được bộ đọc ảnh. Kiểm tra kết nối mạng rồi thử lại.")); };
    document.head.appendChild(script);
  });
  return enginePromise;
}
function draftTopping(t: Variant): DraftDrink {
  return { id: crypto.randomUUID(), name: t.name, category: "Topping", description: "", variants: [{ name: "Tiêu chuẩn", price: t.price }], toppings: [], available: true, art: "milk", selected: true, source: "", review: "" };
}
const validPrices = (items: Variant[]) => items.length <= 20 && items.every(v => v.name.trim() && v.name.length <= 60 && Number.isInteger(v.price) && v.price >= 0 && v.price <= 2000000)
  && new Set(items.map(v => normalize(v.name))).size === items.length;
function withAbort<T>(job: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new Error("Đã hủy quét."));
    signal.addEventListener("abort", abort, { once: true });
    job.then(value => { signal.removeEventListener("abort", abort); resolve(value); }, error => { signal.removeEventListener("abort", abort); reject(error); });
    if (signal.aborted) abort();
  });
}

export default function ImportMenu({ shop, onClose, onSave }: { shop?: Shop; onClose: () => void; onSave: (shop: Record<string, unknown>) => Promise<void> }) {
  const [name, setName] = useState(shop?.name || ""), [description, setDescription] = useState(shop?.description || "");
  const [sourceTab, setSourceTab] = useState<"txt" | "image">("txt");
  const [coverImage, setCoverImage] = useState(shop?.coverImage || "");
  const [sugarAdjustable, setSugarAdjustable] = useState(shop?.sugarAdjustable ?? true);
  const [coverFile, setCoverFile] = useState<{ file: File; url: string; uploaded?: string } | null>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const [itemFiles, setItemFiles] = useState<Record<string, {file: File; url: string; uploaded?: string}>>({});
  const [files, setFiles] = useState<ScanFile[]>([]), [images, setImages] = useState<string[]>(shop?.images || []);
  const [rows, setRows] = useState<DraftDrink[]>(() => [
    ...(shop?.items.map(i => ({ ...i, source: "", review: "", selected: true })) || []),
    ...(shop?.toppingMenu || []).map(draftTopping),
  ]);
  const [raw, setRaw] = useState(""), [unparsed, setUnparsed] = useState<string[]>([]), [textTopping, setTextTopping] = useState(false);
  const [progress, setProgress] = useState(""), [busy, setBusy] = useState(false), [saving, setSaving] = useState(false);
  const [error, setError] = useState(""), [reviewed, setReviewed] = useState(false), [tab, setTab] = useState<"drinks" | "toppings">("drinks");
  const [applyCategories, setApplyCategories] = useState<string[]>([]);
  const workerRef = useRef<OCRWorker | null>(null), urls = useRef<string[]>([]), fileInput = useRef<HTMLInputElement>(null), alive = useRef(true), cancelled = useRef(false);
  const scanController = useRef<AbortController | null>(null);
  const drinks = rows.filter(r => r.category !== "Topping"), toppings = rows.filter(r => r.category === "Topping");
  const catalog = toppingVariants(rows), selected = rows.filter(r => r.selected);
  const pendingReview = selected.filter(r => r.needsReview && !r.confirmed).length;
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; cancelled.current = true; scanController.current?.abort(); void workerRef.current?.terminate().catch(() => {}); urls.current.forEach(u => URL.revokeObjectURL(u)); };
  }, []);
  function addFiles(list: File[]) {
    setError("");
    if (files.length + images.length + list.length > MAX_MENU_IMAGES) { setError("Mỗi quán tối đa " + MAX_MENU_IMAGES + " ảnh menu."); return; }
    if (list.some(f => !["image/png", "image/jpeg", "image/webp"].includes(f.type) || f.size > 8 * 1024 * 1024)) { setError("Chọn ảnh JPG, PNG hoặc WebP, tối đa 8 MB mỗi ảnh."); return; }
    const added = list.map(file => { const url = URL.createObjectURL(file); urls.current.push(url); return { file, url, crop: { ...fullCrop }, columns: 0, toppingOnly: false, enhance: true }; });
    setFiles(old => [...old, ...added]); setReviewed(false);
  }
  function chooseCover(file?: File) {
    if (!file) return;
    setError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) { setError("Ảnh quán cần là JPG, PNG hoặc WebP, tối đa 8 MB."); return; }
    const url = URL.createObjectURL(file); urls.current.push(url);
    setCoverFile({ file, url }); setReviewed(false);
  }
  function chooseItemImage(id: string, file?: File) {
    setError("");
    if (file && (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || !file.size || file.size > 8 * 1024 * 1024)) { setError("Ảnh món cần là JPG, PNG hoặc WebP, tối đa 8 MB."); return; }
    if (file) {
      const url = URL.createObjectURL(file); urls.current.push(url);
      setItemFiles(old => ({...old, [id]: {file, url}}));
    } else { setItemFiles(old => { const next = {...old}; delete next[id]; return next; }); patch(id, {image: ""}); }
    setReviewed(false);
  }
  function importTxt(result: MenuTxtResult) {
    if (shop && normalize(result.name) !== normalize(shop.name) && normalize(result.name) !== normalize(name)) return "File thuộc quán " + result.name + ". Đổi dòng QUAN cho đúng quán đang sửa, hoặc tạo quán mới.";
    const merged = mergeMenuTxt(rows, result.rows);
    if (merged.filter(r => r.category !== "Topping").length > 300 || toppingVariants(merged).length > 20) return "Sau khi ghép, menu vượt 300 món hoặc 20 topping. Bỏ bớt dòng trước khi nhập.";
    setRows(merged); setName(result.name); if (result.description) setDescription(result.description);
    setReviewed(false); setError(""); setTab("drinks"); setUnparsed([]);
    setProgress("Đã nhập TXT. Topping mua thêm được lưu riêng; áp dụng cho danh mục phù hợp ở bảng Topping riêng.");
    return undefined;
  }
  async function uploadImage(file: File) {
    const form = new FormData(); form.set("file", file);
    const res = await fetch("/api/uploads", { method: "POST", body: form });
    const data = await res.json().catch(() => ({})) as { id?: string; error?: string };
    if (!res.ok || !data.id) throw new Error(data.error || (res.status === 413 ? "Ảnh vượt giới hạn tải lên. Chọn ảnh nhỏ hơn 8 MB rồi thử lại." : "Không lưu được ảnh. Kiểm tra kết nối rồi thử lại."));
    return data.id;
  }
  function mergeParsed(result: ReturnType<typeof parseMenuLines>) {
    setUnparsed(result.unparsed);
    if (!result.rows.length) { setError("Chưa tách được món và giá. Thử khoanh từng cột, sửa văn bản hoặc thêm thủ công. Các dòng chưa tách nằm bên dưới."); return; }
    setRows(old => mergeDraftRows(old, result.rows)); setReviewed(false);
    if (result.rows.every(r => r.category === "Topping")) setTab("toppings");
  }
  async function scan() {
    if (!files.length) { setError("Thêm ảnh menu trước khi quét."); return; }
    cancelled.current = false; setBusy(true); setError(""); setProgress("Đang tải bộ đọc tiếng Việt…");
    const controller = new AbortController(); scanController.current = controller;
    const texts: string[] = [], result: ReturnType<typeof parseMenuLines> = { rows: [], unparsed: [] };
    let worker: OCRWorker | null = null, stage = "";
    try {
      await withAbort(loadOCR(), controller.signal);
      if (!alive.current || cancelled.current) return;
      const activeWorker = await withAbort<OCRWorker>(window.Tesseract!.createWorker(ocrLanguage, 1, { ...ocrModelOptions, logger: (m: { status: string; progress?: number }) => {
        if (alive.current && !controller.signal.aborted && m.status === "recognizing text") setProgress(stage + " · " + Math.round((m.progress || 0) * 100) + "%");
        if (alive.current && !controller.signal.aborted && m.status === "loading language traineddata") setProgress("Đang tải bộ đọc tiếng Việt · " + Math.round((m.progress || 0) * 100) + "%");
      } }).then(worker => { if (controller.signal.aborted) void worker.terminate().catch(() => {}); return worker; }), controller.signal);
      worker = activeWorker; workerRef.current = activeWorker;
      for (let i = 0; i < files.length; i++) {
        if (!alive.current || cancelled.current) return;
        const file = files[i], crops = columnCrops(file.crop, file.columns);
        for (let column = 0; column < crops.length; column++) {
          if (!alive.current || cancelled.current) return;
          stage = "Ảnh " + (i + 1) + "/" + files.length + (crops.length > 1 ? " · cột " + (column + 1) : "");
          setProgress(stage + " · đang làm rõ chữ…");
          const canvas = await prepareOCRImage(file.file, crops[column], file.enhance);
          try {
            if (cancelled.current) return;
            await withAbort(activeWorker.setParameters({ tessedit_pageseg_mode: file.columns === 0 ? "3" : "6", preserve_interword_spaces: "1", user_defined_dpi: "300" }), controller.signal);
            const read = await withAbort(activeWorker.recognize(canvas, {}, { text: true, tsv: true, blocks: true }), controller.signal);
            const lines = linesFromTSV(restoreOCRSpaces(read.data, canvas), read.data.text);
            texts.push((file.toppingOnly ? "TOPPING\n" : "") + lines.map(l => l.text).join("\n"));
            const parsed = parseMenuLines(lines, { toppingOnly: file.toppingOnly, sourceLabel: stage });
            result.rows = mergeDraftRows(result.rows, parsed.rows);
            result.unparsed.push(...parsed.unparsed.map(text => stage + " · " + text));
          } finally { canvas.width = 0; canvas.height = 0; }
        }
      }
      if (alive.current && !cancelled.current) {
        setRaw(texts.join("\n\f\n")); mergeParsed(result);
        setProgress("Đã đọc " + result.rows.filter(r => r.category !== "Topping").length + " món và " + result.rows.filter(r => r.category === "Topping").length + " topping. Đối chiếu hai bảng trước khi lưu.");
      }
    } catch (e) {
      if (alive.current && !cancelled.current) setError(e instanceof Error ? e.message : "Không đọc được ảnh. Hãy thử ảnh rõ hơn.");
    } finally {
      if (workerRef.current === worker) workerRef.current = null;
      await worker?.terminate().catch(() => {});
      if (scanController.current === controller) scanController.current = null;
      if (alive.current) { setBusy(false); if (cancelled.current) setProgress("Đã hủy quét. Menu đang chỉnh được giữ lại."); }
    }
  }
  function cancelScan() { cancelled.current = true; scanController.current?.abort(); }
  async function demoImage() {
    try { const res = await fetch("/menu-mau.png"); if (!res.ok) throw new Error(); addFiles([new File([await res.blob()], "menu-mau.png", { type: "image/png" })]); }
    catch { setError("Không tải được menu mẫu."); }
  }
  function patch(id: string, value: Partial<DraftDrink>) {
    setRows(old => old.map(r => r.id === id ? { ...r, ...value, confirmed: "confirmed" in value ? value.confirmed : false } : r)); setReviewed(false);
  }
  function addRow(topping: boolean) {
    const row = draftTopping({ name: "", price: NaN });
    if (!topping) { row.category = "Cà phê"; row.art = "coffee"; }
    setRows(old => [...old, row]); setReviewed(false); setTab(topping ? "toppings" : "drinks");
  }
  function applyToppings() {
    setError("");
    if (!catalog.length || !validPrices(catalog) || toppings.some(t => t.selected && t.needsReview && !t.confirmed)) { setError("Kiểm tra và xác nhận tên, giá topping trước khi áp dụng."); return; }
    setRows(old => old.map(r => r.selected && r.category !== "Topping" && applyCategories.includes(r.category) ? { ...r, toppings: catalog.map(t => ({ ...t })) } : r));
    setReviewed(false); setProgress("Đã áp dụng bảng topping cho các danh mục đã chọn. Có thể chỉnh riêng trong từng món.");
  }
  async function save() {
    setError("");
    const drinkRows = drinks.filter(r => r.selected);
    if (!name.trim() || !drinkRows.length || drinkRows.length > 300) { setError("Điền tên quán và giữ từ 1 đến 300 món."); return; }
    if (!reviewed || pendingReview) { setError("Đối chiếu các dòng được đánh dấu và xác nhận trước khi lưu."); return; }
    if (selected.some(r => !r.name.trim() || !r.category.trim() || r.category.length > 60 || !r.variants.length || !validPrices(r.variants) || !validPrices(r.toppings)) || !validPrices(catalog)) { setError("Kiểm tra tên, danh mục, size / phần và giá: không được để trống, trùng tên hoặc vượt 2.000.000đ. Tối đa 20 topping/size."); return; }
    setSaving(true);
    try {
      const uploaded = [...images];
      for (const item of files) {
        if (item.uploaded) { uploaded.push(item.uploaded); continue; }
        item.uploaded = await uploadImage(item.file); uploaded.push(item.uploaded);
      }
      let savedCover = coverImage;
      if (coverFile) { coverFile.uploaded ||= await uploadImage(coverFile.file); savedCover = coverFile.uploaded; }
      const itemImages: Record<string, string> = {};
      for (const row of drinkRows) {
        const pending = itemFiles[row.id];
        if (pending) { pending.uploaded ||= await uploadImage(pending.file); itemImages[row.id] = pending.uploaded; }
      }
      await onSave({ id: shop?.id, name, description, sugarAdjustable, expectedSugarSettings: shop ? sugarSettingsRevision(shop) : undefined, coverImage: savedCover, images: uploaded, toppingMenu: catalog, items: drinkRows.map(r => ({
        id: r.id, name: r.name, category: r.category, description: r.description, variants: r.variants, toppings: r.toppings, available: r.available, kind: itemKind(r), sugarAdjustable: r.sugarAdjustable, image: itemImages[r.id] ?? r.image ?? "", art: itemKind(r) === "food" ? "food" : artFor(r.name),
      })) });
    } catch (e) { setError(e instanceof Error ? e.message : "Không lưu được menu."); }
    finally { setSaving(false); }
  }
  return <Modal title={shop ? "Chỉnh menu · " + shop.name : "Thêm một quán mới"} subtitle="Nhập TXT hoặc quét ảnh. Phân loại đồ uống / đồ ăn, chọn phần và thêm ảnh riêng cho từng món." onClose={() => { if (!saving && !busy) onClose(); }} wide>
    <div className="import-top"><label className="field">Tên quán<input value={name} maxLength={80} disabled={saving} onChange={e => setName(e.target.value)} placeholder="Ví dụ: Mộc Café"/></label><label className="field">Một lời giới thiệu<input value={description} maxLength={200} disabled={saving} onChange={e => setDescription(e.target.value)} placeholder="Cà phê thơm, trà thanh, ngày mới vui."/></label></div>
    <div className="shop-sugar-settings">
      <label className="check-row"><input type="checkbox" checked={sugarAdjustable} disabled={busy || saving} onChange={e => {
        const enabled = e.target.checked;
        setSugarAdjustable(enabled);
        setRows(rows => rows.map(row => ({...row, sugarAdjustable: enabled})));
        setReviewed(false);
      }}/>Cho chọn lượng đường cho đồ uống của quán</label>
      <p className="helper">Tắt nếu quán pha sẵn, như sâm hoặc nước đóng chai. Có thể chỉnh riêng từng món trong bảng menu.</p>
    </div>
    <div className="shop-photo-field">
      <button className="shop-photo-preview" disabled={busy || saving} aria-label="Chọn ảnh đại diện quán" onClick={() => coverInput.current?.click()}>
        {coverFile || coverImage ? <img src={coverFile?.url || "/api/images/" + coverImage} alt="Ảnh đại diện quán"/> : <ImagePlus size={28} strokeWidth={1.2}/>}
      </button>
      <div><strong>Ảnh đại diện quán</strong><p>Ảnh không gian, mặt tiền hoặc logo · khung ngang 16:9.</p><div className="shop-photo-actions"><button className="text-button" disabled={busy || saving} onClick={() => coverInput.current?.click()}>{coverFile || coverImage ? "Đổi ảnh" : "Tải ảnh quán"}</button>{(coverFile || coverImage) && <button className="text-button danger" disabled={busy || saving} onClick={() => { setCoverFile(null); setCoverImage(""); setReviewed(false); }}>Bỏ ảnh</button>}</div><small>JPG, PNG, WebP · tối đa 8 MB. Hiện trong thư viện quán.</small></div>
      <input ref={coverInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => { chooseCover(e.target.files?.[0]); e.target.value = ""; }}/>
    </div>
    {error && <div className="form-error" role="alert"><AlertCircle size={18}/>{error}</div>}
    <div className="import-layout">
      <section className="import-source">
        <div className="section-mini"><span>01 / NHẬP MENU</span></div>
        <div className="import-tabs" role="group" aria-label="Cách nhập menu"><button disabled={busy || saving} aria-pressed={sourceTab === "txt"} className={sourceTab === "txt" ? "active" : ""} onClick={() => setSourceTab("txt")}>Nhập TXT</button><button disabled={busy || saving} aria-pressed={sourceTab === "image"} className={sourceTab === "image" ? "active" : ""} onClick={() => setSourceTab("image")}>Quét ảnh</button></div>
        <div hidden={sourceTab !== "txt"}><MenuTxtSource disabled={busy || saving} onImport={importTxt} onBusy={setBusy}/></div>
        <div hidden={sourceTab !== "image"}>
        <div className="section-mini"><span>01 / ẢNH & VÙNG QUÉT</span><span>{images.length + files.length}/{MAX_MENU_IMAGES} ảnh</span></div>
        <button className="dropzone" disabled={busy || saving} onClick={() => fileInput.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!busy && !saving) addFiles(Array.from(e.dataTransfer.files)); }}><span className="upload-icon"><ImagePlus size={27}/></span><strong>Thả ảnh menu vào đây</strong><span>hoặc bấm để chọn từ thiết bị</span><small>JPG, PNG, WebP · Tối đa 8 MB / ảnh</small></button>
        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={e => { addFiles(Array.from(e.target.files || [])); e.target.value = ""; }}/>
        {!!images.length && <div className="source-images">{images.map(id => <div key={id}><a href={"/api/images/" + id} target="_blank" rel="noreferrer"><img src={"/api/images/" + id} alt="Ảnh menu gốc đã lưu"/></a><button className="icon-button" disabled={busy || saving} aria-label="Bỏ ảnh menu" onClick={() => { setImages(images.filter(x => x !== id)); setReviewed(false); }}><Trash2 size={15}/></button></div>)}</div>}
        {files.map((file, i) => <MenuScanSource key={file.url} item={file} disabled={busy || saving} onChange={value => setFiles(old => old.map((f, n) => n === i ? { ...f, ...value } : f))} onDelete={() => { URL.revokeObjectURL(file.url); setFiles(old => old.filter(f => f.url !== file.url)); setReviewed(false); }}/>)}
        <button className="primary full" onClick={scan} disabled={busy || saving || !files.length}>{busy ? <LoaderCircle className="spin" size={18}/> : <ScanLine size={18}/>} {busy ? "Đang quét menu…" : "Quét vùng đã chọn"}</button>
        {busy && <button className="text-button full" onClick={cancelScan}>Hủy quét</button>}
        <button className="text-button sample-button" onClick={demoImage} disabled={busy || saving}><FileImage size={15}/>Thử với ảnh menu mẫu</button>
        <p className="helper">Cột không đều: khoanh một cột, quét rồi chuyển sang cột kế. Khu topping riêng: chọn “Chỉ topping”. Quét lại sẽ ghép thêm và báo giá khác, không tự ghi đè giá đang có.</p>
        <details><summary>Văn bản nhận được / dán menu</summary><textarea className="raw-text" value={raw} disabled={busy || saving} onChange={e => setRaw(e.target.value)} rows={9} placeholder={"TRÀ SỮA\nTrà sữa ô long M 35k / L 42k\nTOPPING\nTrân châu 5k"}/><label className="check-row"><input type="checkbox" checked={textTopping} disabled={busy || saving} onChange={e => setTextTopping(e.target.checked)}/>Đoạn văn bản này chỉ có topping</label><button className="secondary full" onClick={() => { setError(""); mergeParsed(parseMenuLines(raw.split(/\r?\n/).map(text => ({ text })), { toppingOnly: textTopping })); }} disabled={!raw.trim() || busy || saving}>Tách từ văn bản</button></details>
        {!!unparsed.length && <details className="unparsed-lines" open><summary>{unparsed.length} dòng chưa tách được món / giá</summary><p>Đối chiếu ảnh; nếu là món hoặc topping, thêm thủ công bên phải.</p><ul>{unparsed.map((line, i) => <li key={i}>{line}</li>)}</ul></details>}
        </div>
      </section>
      <section className="import-review">
        <div className="section-mini"><span>02 / ĐỐI CHIẾU & PHÂN LOẠI</span></div>
        <div className="import-tabs" role="group" aria-label="Bảng menu"><button aria-pressed={tab === "drinks"} className={tab === "drinks" ? "active" : ""} onClick={() => setTab("drinks")}>Đồ uống & món ({drinks.length})</button><button aria-pressed={tab === "toppings"} className={tab === "toppings" ? "active" : ""} onClick={() => setTab("toppings")}>Topping riêng ({toppings.length})</button></div>
        {progress && <p className="scan-progress" role="status">{progress}</p>}
        {!!pendingReview && <p className="review-alert" role="status">{pendingReview} dòng cần kiểm tra riêng trước khi lưu, gồm cả hai bảng.</p>}
        <fieldset className="review-fields" disabled={busy || saving}>
          {!(tab === "drinks" ? drinks : toppings).length ? <div className="import-empty"><ScanLine size={38} strokeWidth={1}/><h3>{tab === "drinks" ? "Món sẽ xuất hiện ở đây" : "Khu topping của quán"}</h3><p>{tab === "drinks" ? "Nhập file TXT, quét ảnh hoặc thêm món thủ công." : "Nhập phần [TOPPING] trong TXT, quét riêng hoặc thêm tên và giá tại đây."}</p></div> : <div className="review-list">{(tab === "drinks" ? drinks : toppings).map(row => <MenuReviewRow key={row.id} row={row} sugarDefault={sugarAdjustable} imagePreview={itemFiles[row.id]?.url} onImage={file => chooseItemImage(row.id, file)} sharedToppings={catalog} onChange={value => patch(row.id, value)} onDelete={() => { setRows(old => old.filter(r => r.id !== row.id)); setReviewed(false); }}/>)}</div>}
          <button className="secondary full" onClick={() => addRow(tab === "toppings")}><Plus size={17}/>{tab === "toppings" ? "Thêm topping" : "Thêm món thủ công"}</button>
          {tab === "toppings" && !!toppings.length && <div className="topping-apply"><h3>Topping này dùng cho món nào?</h3><p>Chọn danh mục rồi bấm áp dụng. Topping của các món trong danh mục đã chọn sẽ được thay bằng bảng này. Sau khi sửa bảng, bấm áp dụng lại để cập nhật.</p>
            <div className="topping-categories">{[...new Set(drinks.filter(r => r.selected).map(r => r.category))].map(category => <label className="check-row" key={category}><input type="checkbox" checked={applyCategories.includes(category)} onChange={e => setApplyCategories(old => e.target.checked ? [...old, category] : old.filter(c => c !== category))}/>{category}</label>)}</div>
            <button className="secondary full" disabled={!catalog.length || !applyCategories.length} onClick={applyToppings}>Áp dụng cho danh mục đã chọn</button>
            <p className="helper">Topping chưa áp dụng vẫn được lưu trong bảng riêng. Bạn có thể chỉnh topping từng món ở bảng Đồ uống & món.</p>
          </div>}
        </fieldset>
      </section>
    </div>
    <div className="modal-foot import-foot"><label className="review-confirm"><input type="checkbox" checked={reviewed} disabled={busy || saving || !!pendingReview} onChange={e => setReviewed(e.target.checked)}/>Tui đã kiểm tra món, size / phần, giá và topping.</label><button className="primary" onClick={save} disabled={busy || saving || !reviewed || !!pendingReview || !drinks.some(r => r.selected)}>{saving ? <LoaderCircle className="spin" size={17}/> : <Check size={17}/>} {saving ? "Đang lưu…" : "Lưu menu vào thư viện"}</button></div>
  </Modal>;
}
