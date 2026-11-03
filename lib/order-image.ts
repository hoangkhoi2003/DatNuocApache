import { BRAND_NAME, money } from "./model";
import type { ExportSummary } from "./order-export";

export type ImageLine = { text: string; x: number; y: number; font: string; color: string; align?: CanvasTextAlign };
export type OrderImagePage = { width: number; height: number; header: ImageLine[]; lines: ImageLine[]; rules: number[]; bodyTop: number; footer?: string };
type Measure = Pick<CanvasRenderingContext2D, "font" | "measureText">;
const WIDTH = 1080, MAX_HEIGHT = 1600, MARGIN = 64, FOOTER = 96;
export type OrderImageMode = "single" | "pages";
const MAX_LONG_HEIGHT = 14000;
const INK = "#2f4028", MUTED = "#69735f", GOLD = "#a18653";

// Wrap by actual glyph width, including long notes without spaces. No truncation.
export function wrapImageText(text: string, width: number, ctx: Measure): string[] {
  const result: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/).filter(Boolean)) {
      const candidate = line ? line + " " + word : word;
      if (ctx.measureText(candidate).width <= width) { line = candidate; continue; }
      if (line) { result.push(line); line = ""; }
      if (ctx.measureText(word).width <= width) { line = word; continue; }
      for (const glyph of Array.from(word)) {
        if (line && ctx.measureText(line + glyph).width > width) { result.push(line); line = ""; }
        line += glyph;
      }
    }
    result.push(line);
  }
  return result;
}

export function layoutOrderImages(summary: ExportSummary, ctx: Measure, mode: OrderImageMode = "pages"): OrderImagePage[] {
  const maxHeight = mode === "single" ? Infinity : MAX_HEIGHT;
  const showPrices = summary.showPrices !== false;
  const header: ImageLine[] = []; let top = 52;
  function heading(text: string, font: string, color: string, height: number, gap: number) {
    ctx.font = font;
    for (const line of wrapImageText(text, WIDTH - MARGIN * 2, ctx)) { header.push({ text: line, x: MARGIN, y: top, font, color }); top += height; }
    top += gap;
  }
  heading(summary.brand || BRAND_NAME, "bold 38px Arial, sans-serif", INK, 48, 12);
  heading(summary.subtitle || (summary.byPerson ? "ĐƠN THEO TÊN NGƯỜI NHẬN" : "ĐƠN TỔNG HỢP GỬI QUÁN"), "bold 17px Arial, sans-serif", GOLD, 24, 24);
  heading(summary.shop, "bold 32px Arial, sans-serif", INK, 42, 8);
  if (summary.title) heading(summary.title, "24px Arial, sans-serif", MUTED, 34, 6);
  const delivery = new Date(summary.delivery);
  if (Number.isFinite(delivery.getTime())) heading("Nhận món: " + new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(delivery), "21px Arial, sans-serif", MUTED, 30, 14);
  heading(summary.totalLabel || ("TỔNG CẢ ĐỢT: " + (summary.quantityLabel || summary.cups + " ly") + (showPrices ? "  ·  " + money(summary.total) : "")), "bold 27px Arial, sans-serif", INK, 38, 28);
  const bodyTop = top, pages: OrderImagePage[] = [];
  let page: OrderImagePage, y: number;
  const begin = (continuation = "") => {
    page = { width: WIDTH, height: mode === "single" ? 800 : MAX_HEIGHT, header, lines: [], rules: [], bodyTop, footer: summary.footer }; pages.push(page); y = bodyTop;
    if (continuation) {
      const savedFont = ctx.font;
      ctx.font = "bold 26px Arial, sans-serif";
      for (const text of wrapImageText(continuation + " (tiếp)", WIDTH - MARGIN * 2, ctx)) {
        page.lines.push({ text, x: MARGIN, y, font: ctx.font, color: GOLD }); y += 38;
      }
      y += 8; ctx.font = savedFont;
    }
  };
  begin();
  type RowLine = { text: string; font: string; color: string; height: number; amount?: string; x?: number };
  function block(lines: RowLine[], rule = false, continuation = "", startsWithHeading = false) {
    const height = lines.reduce((n, l) => n + l.height, 0) + 22;
    if (height <= maxHeight - FOOTER - bodyTop && y + height > maxHeight - FOOTER && page.lines.length) begin(startsWithHeading ? "" : continuation);
    for (const line of lines) {
      if (y + line.height > maxHeight - FOOTER) begin(continuation);
      page.lines.push({ text: line.text, x: line.x ?? MARGIN, y, font: line.font, color: line.color });
      if (line.amount) page.lines.push({ text: line.amount, x: WIDTH - MARGIN, y: y + 2, font: "24px Arial, sans-serif", color: INK, align: "right" });
      y += line.height;
      page.height = Math.min(maxHeight, Math.max(800, y + FOOTER));
    }
    if (rule) page.rules.push(y + 7);
    y += 22;
    page.height = Math.min(maxHeight, Math.max(800, y + FOOTER));
    if (mode === "single" && page.height > MAX_LONG_HEIGHT) throw new Error("Đơn quá dài cho một ảnh rõ chữ trên điện thoại. Chọn Chia trang để xuất đủ nội dung.");
  }
  if (summary.intro?.length) {
    ctx.font = "22px Arial, sans-serif";
    block(summary.intro.flatMap(text => wrapImageText(text, WIDTH - MARGIN * 2, ctx).map(text => ({text, font: ctx.font, color: MUTED, height: 33}))), true);
  }
  for (const section of summary.sections) {
    for (const [index, row] of section.rows.entries()) {
      const lines: RowLine[] = [];
      if (index === 0 && section.heading) {
        ctx.font = "bold 26px Arial, sans-serif";
        wrapImageText(section.heading, WIDTH - MARGIN * 2 - (showPrices ? 240 : 0), ctx).forEach((text, i) => lines.push({ text, font: ctx.font, color: GOLD, height: 38, amount: i === 0 && showPrices ? money(section.total || 0) : undefined }));
      }
      ctx.font = "bold 26px Arial, sans-serif";
      wrapImageText(row.quantity + " × " + row.description, WIDTH - MARGIN * 2 - (showPrices ? 240 : 0), ctx).forEach((text, i) => lines.push({ text, font: ctx.font, color: INK, height: 38, amount: i === 0 && showPrices ? money(row.total) : undefined }));
      if (row.people.length) {
        ctx.font = "22px Arial, sans-serif";
        wrapImageText(row.people.join(", "), WIDTH - MARGIN * 2, ctx).forEach(text => lines.push({ text, font: ctx.font, color: MUTED, height: 33 }));
      }
      block(lines, true, section.heading, index === 0 && !!section.heading);
    }
    if (section.details?.length) {
      ctx.font = "22px Arial, sans-serif";
      block(section.details.flatMap(text => wrapImageText(section.heading + " · " + text, WIDTH - MARGIN * 2, ctx).map(text => ({text, font: ctx.font, color: MUTED, height: 33}))), true, section.heading);
    }
  }
  if (!page!.lines.length) page!.height = 800;
  return pages;
}

export function drawOrderImage(canvas: HTMLCanvasElement, page: OrderImagePage, index: number, totalPages: number) {
  canvas.width = page.width; canvas.height = page.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Thiết bị chưa hỗ trợ xuất ảnh. Bạn có thể dùng Copy đơn.");
  ctx.fillStyle = "#faf9f3"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = GOLD; ctx.fillRect(0, 0, canvas.width, 9);
  ctx.fillStyle = "#e7e8dc"; ctx.fillRect(MARGIN, page.bodyTop - 17, canvas.width - MARGIN * 2, 2);
  ctx.textBaseline = "top";
  for (const line of [...page.header, ...page.lines]) {
    ctx.font = line.font; ctx.fillStyle = line.color; ctx.textAlign = line.align || "left"; ctx.fillText(line.text, line.x, line.y);
  }
  ctx.fillStyle = "#e5e8db";
  for (const y of page.rules) ctx.fillRect(MARGIN, y, canvas.width - MARGIN * 2, 1);
  ctx.textAlign = "left"; ctx.font = "19px Arial, sans-serif"; ctx.fillStyle = MUTED;
  ctx.fillText(page.footer || "Tiền món và topping · Chưa gồm phí giao hàng", MARGIN, canvas.height - 53);
  ctx.textAlign = "right"; ctx.fillText("Trang " + (index + 1) + "/" + totalPages, canvas.width - MARGIN, canvas.height - 53);
}
