import { artFor, drinkCategories, foodCategories, normalize, type Drink, type Variant } from "./model";

export type DraftDrink = Drink & {
  source: string; review: string; selected: boolean;
  needsReview?: boolean; confirmed?: boolean; confidence?: number;
};
export type MenuLine = { text: string; confidence?: number };
export type ParseOptions = { toppingOnly?: boolean; sourceLabel?: string };
export const categories = [...drinkCategories, ...foodCategories, "Topping", "Khác"];
const headingAliases: Record<string, string> = {
  coffee: "Cà phê", coffees: "Cà phê", "ca phe viet": "Cà phê",
  "milk tea": "Trà sữa", "fruit tea": "Trà trái cây", tea: "Trà trái cây",
  juice: "Nước ép", juices: "Nước ép", "sinh to": "Nước ép",
  blended: "Đá xay", toppings: "Topping", topping: "Topping",
  "topping them": "Topping", "them topping": "Topping", "topping / add-ons": "Topping",
  "add-ons": "Topping", "add ons": "Topping", "mon them": "Topping", "them": "Topping",
  "do uong": "Khác", "thuc uong": "Khác", "do uong khac": "Khác", "nuoc uong": "Khác",
};

function heading(line: string): { category: string; sharedPrice?: number } | null {
  const n = normalize(line).replace(/[():]/g, " ").replace(/\s+/g, " ").trim();
  const topping = n.match(/^(?:toppings?|them topping|add[- ]ons?|mon them)(?:\s+(?:them|dong gia))?\s*[+:\-]?\s*(\d+(?:[.,]\d+)?)\s*(k|d|vnd)?$/);
  if (topping) {
    const p = parsePrices(topping[1] + (topping[2] || ""), []);
    if (p) return { category: "Topping", sharedPrice: p.variants[0].price };
  }
  const category = categories.find(c => normalize(c) === n) || headingAliases[n];
  return category ? { category } : null;
}

// Only correct OCR confusions inside a candidate price suffix, never in names.
function parsePrices(value: string, sizes: string[]) {
  const fixed = value.replace(/[\dOoIl.,]+/g, token => /\d/.test(token) ? token.replace(/[Oo]/g, "0").replace(/[Il]/g, "1") : token);
  let rest = fixed.trim();
  const values: { name?: string; price: number }[] = [];
  while (rest && values.length < 5) {
    const match = rest.match(/^\+?\s*(?:(XL|[SML])\s*[:=]?\s*)?(\d{1,3}(?:[., ]\d{3})+|\d{1,7}(?:[.,]\d{1,2})?)(?:\s*(vnd|vnđ|k|đ|d|₫))?(?=\s|[/|–—-]|$)/i);
    if (!match) return null;
    let price = /[., ]\d{3}/.test(match[2]) ? Number(match[2].replace(/[., ]/g, "")) : Number(match[2].replace(",", "."));
    if (match[3]?.toLowerCase() === "k" || (!match[3] && price > 0 && price < 1000)) price *= 1000;
    values.push({ name: match[1]?.toUpperCase(), price: Math.round(price) });
    rest = rest.slice(match[0].length);
    if (rest && !/^[\s/|–—-]+/.test(rest)) return null;
    rest = rest.replace(/^[\s/|–—-]+/, "");
  }
  if (rest || !values.length || values.length > 4) return null;
  const variants = values.map((v, i) => ({ name: v.name || sizes[i] || (values.length === 1 ? "Tiêu chuẩn" : "Giá " + (i + 1)), price: v.price }));
  const ambiguous = values.length > 1 && (!sizes.length || sizes.length !== values.length) && !values.every(v => v.name);
  return { variants, correction: fixed !== value, ambiguous };
}

function splitItem(line: string, sizes: string[]) {
  for (let i = 1; i < line.length; i++) {
    if (!/[\s.:|–—-]/.test(line[i - 1])) continue;
    const price = parsePrices(line.slice(i), sizes);
    if (!price) continue;
    const name = line.slice(0, i).replace(/[.\s:|–—-]+$/, "").replace(/^\d+[.)]\s*/, "").trim();
    if (name.length >= 2 && /\p{L}/u.test(name)) return { name, ...price };
  }
  return null;
}

function inferredCategory(name: string) {
  const n = normalize(name);
  return /matcha/.test(n) ? "Matcha" : /ca phe|bac xiu|coffee|espresso|latte/.test(n) ? "Cà phê"
    : /tra sua|hong tra sua|o long sua/.test(n) ? "Trà sữa" : /nuoc ep|^ep |sinh to/.test(n) ? "Nước ép"
    : /tra|tea/.test(n) ? "Trà trái cây" : "Khác";
}

export function parseMenuLines(lines: MenuLine[], options: ParseOptions = {}) {
  const rows: DraftDrink[] = [], unparsed: string[] = [];
  let category = options.toppingOnly ? "Topping" : "Khác", sizes: string[] = [];
  let sharedPrice: number | undefined, pending: MenuLine | undefined;
  const flush = () => { if (pending) unparsed.push(pending.text); pending = undefined; };
  for (const input of lines) {
    if (input.text.includes("\f")) { flush(); category = options.toppingOnly ? "Topping" : "Khác"; sizes = []; sharedPrice = undefined; continue; }
    const line = input.text.trim().replace(/^[•*–—]\s*/, "");
    if (!line) continue;
    const h = heading(line);
    if (h) { flush(); category = options.toppingOnly ? "Topping" : h.category; sizes = []; sharedPrice = h.sharedPrice; continue; }
    if (/^(?:size\s*)?(?:[SML]\s*[/|\s]\s*){1,2}[SML]$/i.test(line)) {
      flush(); sizes = line.replace(/^size\s*/i, "").match(/[SML]/gi)!.map(x => x.toUpperCase()); continue;
    }
    const n = normalize(line);
    if (/^(hotline|dia chi|address|tel|www|https|vat|gia da|gia chua|ship|mien phi|dang cap nhat)/.test(n) || /\b0\d{8,10}\b/.test(n)) { flush(); continue; }
    let parsed = splitItem(line, sizes), source = line, confidence = input.confidence, joinedLines = false;
    if (!parsed && pending) {
      const prices = parsePrices(line, sizes);
      if (prices) {
        parsed = { name: pending.text, ...prices };
        source = pending.text + " / " + line;
        joinedLines = true;
        confidence = Math.min(confidence ?? 100, pending.confidence ?? 100);
        pending = undefined;
      }
    }
    if (!parsed && category === "Topping" && sharedPrice !== undefined && /\p{L}/u.test(line)) {
      parsed = { name: line, variants: [{ name: "Tiêu chuẩn", price: sharedPrice }], correction: false, ambiguous: false };
      source = line + " · giá chung khu topping";
    }
    if (!parsed) {
      flush();
      if (/\p{L}/u.test(line)) pending = { text: line, confidence };
      else unparsed.push(line);
      continue;
    }
    flush();
    const inferred = category === "Khác" ? inferredCategory(parsed.name) : category;
    const problems: string[] = [];
    if (joinedLines) problems.push("Tên và giá nằm ở hai dòng; kiểm tra ghép đúng món.");
    if (parsed.correction) problems.push("Có chữ bị nhầm thành số trong giá; kiểm tra lại.");
    if (parsed.ambiguous) problems.push("Chưa rõ size hoặc khoảng giá. Đặt lại tên size theo menu gốc.");
    if (parsed.variants.some(v => v.price < 1000 || v.price > 2000000)) problems.push("Cần kiểm tra giá.");
    if (confidence !== undefined && confidence < 75) problems.push("Chữ hoặc giá đọc chưa rõ; đối chiếu ảnh gốc.");
    const duplicate = rows.find(r => normalize(r.name) === normalize(parsed.name) && r.category === inferred);
    if (duplicate) {
      duplicate.review = "Tên món xuất hiện nhiều lần. Đang giữ giá đầu; đối chiếu: " + source;
      duplicate.needsReview = true; duplicate.confirmed = false;
      continue;
    }
    rows.push({
      id: crypto.randomUUID(), name: parsed.name, category: inferred, description: "",
      variants: parsed.variants, toppings: [], available: true, art: artFor(parsed.name),
      source: (options.sourceLabel ? options.sourceLabel + " · " : "") + source,
      review: problems.join(" ") || "Đối chiếu tên và giá với ảnh.",
      selected: true, needsReview: !!problems.length, confirmed: false, confidence,
    });
  }
  flush();
  return { rows, unparsed };
}

export function parseMenuText(text: string, options: ParseOptions = {}): DraftDrink[] {
  return parseMenuLines(text.split(/\r?\n/).map(text => ({ text })), options).rows;
}

export function mergeDraftRows(current: DraftDrink[], incoming: DraftDrink[]) {
  const next = current.map(r => ({ ...r }));
  for (const item of incoming) {
    const existing = next.find(r => normalize(r.name) === normalize(item.name) && r.category === item.category);
    if (!existing) { next.push(item); continue; }
    if (JSON.stringify(existing.variants) !== JSON.stringify(item.variants)) {
      existing.review = "Giá quét khác giá đang có. Đang giữ giá cũ; ảnh mới: " + item.source;
      existing.source = item.source; existing.needsReview = true; existing.confirmed = false;
    }
  }
  return next;
}

export function toppingVariants(rows: DraftDrink[]): Variant[] {
  return rows.filter(r => r.selected && r.category === "Topping").flatMap(r =>
    r.variants.map(v => ({ name: r.name + (r.variants.length > 1 ? " · " + v.name : ""), price: v.price })));
}
