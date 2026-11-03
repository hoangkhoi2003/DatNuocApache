"use client";
import { useEffect, useRef, useState } from "react";
import { FileText, Download, LoaderCircle } from "lucide-react";
import { MAX_MENU_TXT_BYTES, MENU_TXT_EXAMPLE, parseMenuTxt, type MenuTxtIssue, type MenuTxtResult } from "../lib/menu-txt";

export function MenuTxtSource({ disabled, onImport, onBusy }: { disabled: boolean; onImport: (result: MenuTxtResult) => string | undefined; onBusy: (busy: boolean) => void }) {
  const [text, setText] = useState(""), [issues, setIssues] = useState<MenuTxtIssue[]>([]), [reading, setReading] = useState(false), [notice, setNotice] = useState("");
  const input = useRef<HTMLInputElement>(null), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  function apply(value: string) {
    const result = parseMenuTxt(value); setIssues(result.errors); setNotice("");
    if (!result.ok) return;
    const error = onImport(result);
    if (error) { setIssues([{ line: 1, message: error }]); return; }
    setNotice("Đã nhập " + result.rows.filter(r => r.category !== "Topping").length + " món và " + result.rows.filter(r => r.category === "Topping").length + " topping vào bảng đối chiếu.");
  }
  async function read(files: File[]) {
    if (disabled || reading) return;
    setIssues([]); setNotice("");
    if (files.length !== 1 || !/\.txt$/i.test(files[0].name) || files[0].size > MAX_MENU_TXT_BYTES) { setIssues([{ line: 1, message: "Chọn một file .txt UTF-8, tối đa 256 KB." }]); return; }
    setReading(true); onBusy(true);
    try {
      const value = new TextDecoder("utf-8", { fatal: true }).decode(await files[0].arrayBuffer());
      if (alive.current) { setText(value); apply(value); }
    } catch { if (alive.current) setIssues([{ line: 1, message: "Không đọc được file. Lưu lại bằng UTF-8 trong Notepad hoặc VS Code rồi thử lại." }]); }
    finally { if (alive.current) { setReading(false); onBusy(false); } }
  }
  return <div className="txt-source">
    <div className="txt-intro"><FileText size={25} strokeWidth={1.3}/><div><h3>Menu rõ ràng, từng dòng một.</h3><p>Giữ nguyên tên món, size / phần và giá bạn ghi trong file.</p></div></div>
    <div className="txt-downloads"><a href="/menu-template.txt" download><Download size={15}/>Tải mẫu TXT</a><a href="/menu-1995.txt" download><Download size={15}/>Menu 1995 từ ảnh của bạn</a></div>
    <button className="dropzone txt-dropzone" disabled={disabled || reading} onClick={() => input.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void read(Array.from(e.dataTransfer.files)); }}>
      {reading ? <LoaderCircle className="spin" size={26}/> : <FileText size={28} strokeWidth={1.2}/>}<strong>{reading ? "Đang đọc file…" : "Chọn hoặc thả file TXT"}</strong><span>Menu tự xuất hiện ở bảng bên cạnh</span><small>UTF-8 · tối đa 256 KB</small>
    </button>
    <input ref={input} type="file" accept=".txt,text/plain" hidden onChange={e => { const files = Array.from(e.target.files || []); e.target.value = ""; if (files.length) void read(files); }}/>
    <details className="txt-guide"><summary>Cách ghi menu trong file</summary><pre>{MENU_TXT_EXAMPLE}</pre><p>Giá dùng số đầy đủ: <b>25000</b>. Mỗi danh mục nằm trong dấu [ ]. Size / phần ngăn cách bằng dấu ;. Món ăn có thể ghi 1 phần=25000 hoặc Phần lớn=35000. Phần sau dấu | thứ hai là mô tả, gồm topping đã có sẵn trong giá.</p><p><b>[TOPPING]</b> là các món mua thêm. Sau khi nhập, chọn danh mục được dùng topping rồi bấm áp dụng ở bảng Topping riêng.</p></details>
    <label className="field txt-paste">Hoặc dán nội dung TXT<textarea rows={10} spellCheck={false} value={text} disabled={disabled || reading} onChange={e => { setText(e.target.value); setIssues([]); setNotice(""); }} placeholder={MENU_TXT_EXAMPLE}/></label>
    <button className="secondary full" disabled={disabled || reading || !text.trim()} onClick={() => apply(text)}>Nhập nội dung vào bảng</button>
    {!!issues.length && <div className="txt-errors" role="alert"><strong>Chưa nhập. Sửa các dòng sau rồi thử lại:</strong><ul>{issues.map((issue, i) => <li key={i}>Dòng {issue.line}: {issue.message}</li>)}</ul></div>}
    {notice && <p className="scan-progress" role="status">{notice}</p>}
    <p className="helper">Nhập lại sẽ cập nhật giá và mô tả của món trùng tên trong cùng danh mục. Ảnh món, nhóm món và các món khác vẫn được giữ. Thay đổi chỉ lưu khi bạn bấm “Lưu menu”.</p>
  </div>;
}
