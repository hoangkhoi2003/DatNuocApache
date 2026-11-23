import { artFor, normalize, type Variant } from "./model";
import type { DraftDrink } from "./menu-parser";

export const MAX_MENU_TXT_BYTES = 256 * 1024;
export const MENU_TXT_EXAMPLE = `TRAM-NUOC/1
QUAN: Quán của team
MO_TA: Một ly ngon, một buổi sáng vui.

[Trà sữa]
Trà sữa truyền thống | L=25000; XL=33000 | Đã bao gồm topping
Trà sữa ô long | L=28000; XL=36000

[Dừa tươi]
Dừa tắc | XL=22000

[Bánh tráng]
Bánh tráng trộn | Phần nhỏ=20000; Phần lớn=30000 | Có trứng cút và khô bò

[Ăn vặt]
Khoai tây chiên | 1 phần=25000

[TOPPING]
Trân châu đen | 6000
Pudding | 6000`;

export type MenuTxtIssue = { line: number; message: string };
export type MenuTxtResult = { ok: boolean; name: string; description: string; rows: DraftDrink[]; errors: MenuTxtIssue[] };

// Deliberately separate from OCR: never guess names, digits, units or size columns.
export function parseMenuTxt(text: string): MenuTxtResult {
  const errors: MenuTxtIssue[] = [], rows: DraftDrink[] = [];
  const fail = (line: number, message: string) => { errors.push({ line, message }); };
  if (new TextEncoder().encode(text).length > MAX_MENU_TXT_BYTES) return { ok: false, name: "", description: "", rows: [], errors: [{ line: 1, message: "File tối đa 256 KB." }] };
  let name = "", description = "", category = "", header = false, named = false, described = false;
  const seen = new Set<string>();
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  const amount = (value: string, line: number) => {
    if (!/^(0|[1-9]\d*)$/.test(value) || Number(value) > 2000000 || (Number(value) > 0 && Number(value) < 1000)) {
      fail(line, "Giá ghi đầy đủ bằng đồng: 25000 (không ghi 25, 25k, 25.000 hoặc chữ đ). Từ 1.000 đến 2.000.000đ; miễn phí ghi 0."); return null;
    }
    return Number(value);
  };
  for (const [index, raw] of lines.entries()) {
    const line = index + 1, value = raw.trim();
    if (!value || value.startsWith("#")) continue;
    if (!header) { header = true; if (value !== "TRAM-NUOC/1") fail(line, "Dòng đầu cần là TRAM-NUOC/1."); continue; }
    if (/^(QUAN|MO_TA):/.test(value)) {
      const isName = value.startsWith("QUAN:"), content = value.slice(value.indexOf(":") + 1).trim();
      if (category || (isName ? named : described)) { fail(line, "QUAN và MO_TA chỉ ghi một lần, trước các danh mục."); continue; }
      if (content.length > (isName ? 80 : 200) || (isName && !content)) fail(line, isName ? "Tên quán cần từ 1–80 ký tự." : "Giới thiệu tối đa 200 ký tự.");
      if (isName) { name = content; named = true; } else { description = content; described = true; }
      continue;
    }
    if (value.startsWith("[")) {
      const match = value.match(/^\[([^\[\]|]+)\]$/);
      if (!match || !match[1].trim() || match[1].trim().length > 60) { category = ""; fail(line, "Danh mục có dạng [Trà sữa], dài tối đa 60 ký tự."); continue; }
      category = normalize(match[1]) === "topping" ? "Topping" : match[1].trim(); continue;
    }
    if (!category) { fail(line, "Thêm [Tên danh mục] trước các món, hoặc [TOPPING] trước topping."); continue; }
    const parts = value.split("|").map(s => s.trim()), topping = category === "Topping";
    if (parts.length < 2 || parts.length > (topping ? 2 : 3)) { fail(line, topping ? "Topping ghi: Tên topping | 6000" : "Món ghi: Tên món | L=25000; XL=33000 | Mô tả tùy chọn"); continue; }
    const [itemName, prices, note = ""] = parts;
    if (!itemName || itemName.length > (topping ? 60 : 120) || note.length > 300) { fail(line, "Tên món tối đa 120 ký tự, tên topping 60, mô tả 300; không để trống tên."); continue; }
    const key = normalize(category) + "\u0000" + normalize(itemName);
    if (seen.has(key)) { fail(line, "Tên bị trùng trong cùng danh mục: " + itemName); continue; }
    seen.add(key);
    const variants: Variant[] = [];
    if (topping) { const price = amount(prices, line); if (price !== null) variants.push({ name: "Tiêu chuẩn", price }); }
    else for (const pair of prices.split(";")) {
      const split = pair.trim().split("=");
      if (split.length !== 2 || !split[0].trim() || split[0].trim().length > 60) { fail(line, "Mỗi size ghi Tên=Giá; ngăn cách các size bằng dấu ;"); continue; }
      const size = split[0].trim(), price = amount(split[1].trim(), line);
      if (variants.some(v => normalize(v.name) === normalize(size))) { fail(line, "Size bị trùng: " + size); continue; }
      if (price !== null) variants.push({ name: size, price });
    }
    if (!variants.length || variants.length > 20) fail(line, "Mỗi món cần từ 1 đến 20 size; topping có một giá.");
    rows.push({ id: crypto.randomUUID(), name: itemName, category, description: note, variants, toppings: [], available: true, art: artFor(itemName), source: "TXT · dòng " + line, review: "", selected: true, confirmed: false });
  }
  if (!header) fail(1, "File đang trống. Dùng mẫu TXT để bắt đầu.");
  if (!named || !name) fail(1, "Thiếu QUAN: Tên quán ở đầu file.");
  const drinks = rows.filter(r => r.category !== "Topping").length;
  if (!drinks || drinks > 300) fail(lines.length, "Menu cần từ 1 đến 300 món đồ uống / món ăn.");
  if (rows.length - drinks > 20) fail(lines.length, "Tối đa 20 topping trong bảng chung.");
  return { ok: !errors.length, name, description, rows: errors.length ? [] : rows, errors };
}

// An explicit TXT import updates matching names while keeping order identities and
// per-drink availability/topping choices. Other rows remain for deliberate review.
export function mergeMenuTxt(current: DraftDrink[], incoming: DraftDrink[]) {
  const key = (r: DraftDrink) => normalize(r.category) + "\u0000" + normalize(r.name);
  const next = current.map(r => ({ ...r }));
  for (const row of incoming) {
    const index = next.findIndex(r => key(r) === key(row));
    if (index < 0) next.push(row);
    else { const old = next[index]; next[index] = { ...row, id: old.id, kind: old.kind, sugarAdjustable: old.sugarAdjustable, image: old.image, available: old.available, toppings: old.toppings.map(t => ({ ...t })) }; }
  }
  return next;
}
