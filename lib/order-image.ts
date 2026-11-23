import { money } from "./model";
import type { ExportSummary } from "./order-export";

type Measure = Pick<CanvasRenderingContext2D, "font" | "measureText">;
type Line = { text: string; x: number; y: number; font: string; color: string; align: CanvasTextAlign };
export type QrArtwork = { source: CanvasImageSource; width: number; height: number };
export type BillImage = { width: number; height: number; lines: Line[]; rules: number[]; qr?: QrArtwork & {x: number; y: number} };
const WIDTH = 960, PAD = 52;
const INK = "#263c31", MUTED = "#53685b", GREEN = "#245d45";
const heading = "bold 40px Arial, sans-serif", bold = "bold 29px Arial, sans-serif";
const body = "24px Arial, sans-serif", label = "bold 21px Arial, sans-serif";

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

export function layoutOrderImage(summary: ExportSummary, ctx: Measure, qrArtwork?: QrArtwork): BillImage {
  const shop = summary.audience === "shop";
  const lines: Line[] = [], rules: number[] = [];
  let y = 44;
  function line(text: string, x: number, font: string, color: string, align: CanvasTextAlign = "left") {
    lines.push({ text, x, y, font, color, align });
  }
  function paragraph(text: string, font: string, color: string, width: number, leading: number, x = PAD) {
    ctx.font = font;
    for (const part of wrapImageText(text, width, ctx)) {
      line(part, x, font, color);
      y += leading;
    }
  }
  const content = WIDTH - PAD * 2;
  if (shop) {
    line("APACHE 2", PAD, label, GREEN);
    y += 34;
    paragraph(summary.shop, heading, INK, content, 54);
    const delivery = new Date(summary.delivery);
    if (Number.isFinite(delivery.getTime())) {
      const time = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit",
        month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(delivery);
      paragraph("Nhận món " + time, body, MUTED, content, 36);
    }
  } else {
    paragraph("Bill team", heading, INK, content, 54);
  }
  paragraph(summary.totalLabel, bold, GREEN, content, 42);
  y += 16;
  rules.push(y);
  y += 20;
  if (shop) {
    line("MÓN / NGƯỜI ĐẶT", PAD, label, MUTED);
    line("SỐ LƯỢNG", WIDTH - PAD, label, MUTED, "right");
    y += 35;
  }
  for (const section of summary.sections) {
    if (section.heading) {
      y += 8;
      if (section.total !== undefined) line(money(section.total), WIDTH - PAD, bold, GREEN, "right");
      paragraph(section.heading, bold, GREEN, content - 240, 39);
    }
    for (const row of section.rows) {
      if (shop) line(String(row.quantity), WIDTH - PAD, bold, INK, "right");
      const name = shop ? row.name : row.quantity + " × " + row.name;
      const x = shop ? PAD : PAD + 18;
      const width = shop ? content - 150 : content - 18;
      paragraph(name, shop ? bold : body, INK, width, shop ? 40 : 35, x);
      if (row.details) paragraph(row.details, body, MUTED, width, 34, x);
      if (row.people.length) paragraph("Người đặt: " + row.people.join(", "), body, MUTED, content, 34);
      y += 12;
      if (shop) { rules.push(y); y += 20; }
    }
    if (!shop) { rules.push(y); y += 18; }
  }
  let qr: BillImage["qr"];
  if (!shop && summary.paymentQr) {
    if (!qrArtwork || qrArtwork.width <= 0 || qrArtwork.height <= 0) throw new Error("Chưa tải được ảnh QR. Thử lại để xuất đủ bill và QR.");
    y += 16;
    paragraph("Quét QR để chuyển khoản", bold, GREEN, content, 42);
    const scale = Math.min(560 / qrArtwork.width, 680 / qrArtwork.height);
    const width = Math.round(qrArtwork.width * scale), height = Math.round(qrArtwork.height * scale);
    qr = {source:qrArtwork.source, x:Math.round((WIDTH - width) / 2), y, width, height};
    y += height + 22;
    for (const detail of [summary.paymentQr.bankName, summary.paymentQr.accountHolder, summary.paymentQr.accountNumber]) {
      if (detail) paragraph(detail, body, INK, content, 34);
    }
  }
  return { width: WIDTH, height: Math.ceil(y + 25), lines, rules, qr };
}

function firstAtOrAfter<T>(entries: T[], target: number, position: (entry: T) => number) {
  let low = 0, high = entries.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (position(entries[middle]) < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

// Text can extend above its top baseline, particularly with Vietnamese accents.
// Include overlapping glyphs and rules on both sides of each strip boundary.
export function drawImageBand(canvas: HTMLCanvasElement, image: BillImage, top: number, height: number) {
  canvas.width = image.width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Thiết bị chưa hỗ trợ tạo ảnh.");
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, canvas.width, height);
  ctx.translate(0, -top);
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, 0, image.width, 8);
  ctx.fillStyle = "#cbd6cb";
  for (let i = firstAtOrAfter(image.rules, top - 2, y => y); i < image.rules.length; i++) {
    const y = image.rules[i];
    if (y >= top + height) break;
    ctx.fillRect(PAD, y, image.width - 2 * PAD, 2);
  }
  ctx.textBaseline = "top";
  for (let i = firstAtOrAfter(image.lines, top - 64, line => line.y); i < image.lines.length; i++) {
    const line = image.lines[i];
    if (line.y > top + height + 32) break;
    ctx.font = line.font; ctx.fillStyle = line.color; ctx.textAlign = line.align;
    ctx.fillText(line.text, line.x, line.y);
  }
  if (image.qr && image.qr.y < top + height && image.qr.y + image.qr.height > top) {
    const qr = image.qr;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(qr.x, qr.y, qr.width, qr.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr.source, qr.x, qr.y, qr.width, qr.height);
  }
  return ctx;
}
