import type { MenuLine } from "./menu-parser";

export type Crop = { x: number; y: number; width: number; height: number };
export const fullCrop: Crop = { x: 0, y: 0, width: 1, height: 1 };
export const ocrLanguage = "vie";
export const ocrModelOptions = { langPath: "https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/4.1.0", gzip: false, cachePath: "tram-menu-vie-best-410" };
type Word = { text: string; x: number; y: number; width: number; height: number; confidence: number };
type Box = { x0: number; y0: number; x1: number; y1: number };
type OCRSymbol = { text: string; bbox: Box };
type OCRWord = { text: string; bbox: Box; symbols?: OCRSymbol[] };
export type OCRData = { text: string; tsv?: string; blocks?: { paragraphs: { lines: { words: OCRWord[] }[] }[] }[] | null };

// Recover spaces only when the image contains a clear blank gap between letters.
// Geometry can still be imperfect, so any recovered spacing requires confirmation.
export function restoreOCRSpaces(data: OCRData, canvas: HTMLCanvasElement): string {
  const replacements = new Map<string, string>();
  const ctx = canvas.getContext("2d");
  if (!ctx || !data.blocks) return data.tsv || "";
  for (const word of data.blocks.flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words)))) {
    if (!word.symbols || word.symbols.length < 5 || !/^\p{L}+$/u.test(word.text)) continue;
    const { x0, y0, x1, y1 } = word.bbox, width = x1 - x0, height = y1 - y0;
    if (width <= 0 || height <= 0 || x0 < 0 || y0 < 0 || x1 > canvas.width || y1 > canvas.height) continue;
    const pixels = ctx.getImageData(x0, y0, width, height).data, blank: number[] = [];
    for (let x = 0; x < width; x++) {
      let ink = false;
      for (let y = 0; y < height; y++) {
        const i = (y * width + x) * 4;
        if (pixels[i] + pixels[i + 1] + pixels[i + 2] < 480) { ink = true; break; }
      }
      if (!ink) blank.push(x);
    }
    const spaces = new Set<number>();
    for (let i = 0; i < blank.length; i++) {
      const begin = blank[i];
      while (i + 1 < blank.length && blank[i + 1] === blank[i] + 1) i++;
      const end = blank[i];
      if (begin === 0 || end === width - 1 || end - begin + 1 < Math.max(5, height * .25)) continue;
      const boundary = x0 + end;
      const index = word.symbols.findIndex(s => (s.bbox.x0 + s.bbox.x1) / 2 > boundary);
      if (index > 0) spaces.add(index);
    }
    if (spaces.size) replacements.set(x0 + ":" + y0, word.symbols.map((s, i) => (spaces.has(i) ? " " : "") + s.text).join(""));
  }
  return (data.tsv || "").split("\n").map(line => {
    const fields = line.split("\t"), replacement = replacements.get(fields[6] + ":" + fields[7]);
    if (fields[0] === "5" && replacement) { fields[10] = String(Math.min(74, Number(fields[10]))); fields.splice(11, fields.length - 11, replacement); }
    return fields.join("\t");
  }).join("\n");
}

// Rejoin words at the same height, including prices that OCR puts in a separate block.
// Split side-by-side entries after a price, then read each column top to bottom.
export function linesFromTSV(tsv: string, fallback = ""): MenuLine[] {
  const words: Word[] = tsv.split(/\r?\n/).slice(1).flatMap(line => {
    const fields = line.split("\t"), [level, , , , , , x, y, width, height, confidence] = fields.map(Number);
    const text = fields.slice(11).join("\t").trim();
    return level === 5 && text && [x, y, width, height, confidence].every(Number.isFinite)
      ? [{ text, x, y, width, height, confidence }] : [];
  });
  if (!words.length) return fallback.split(/\r?\n/).map(text => ({ text }));
  const rows: Word[][] = [];
  for (const word of words.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.find(row => {
      const first = row[0];
      const overlap = Math.min(word.y + word.height, first.y + first.height) - Math.max(word.y, first.y);
      return overlap > Math.min(word.height, first.height) * .45;
    });
    if (row) row.push(word); else rows.push([word]);
  }
  const segments: { words: Word[]; x: number; y: number }[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let part: Word[] = [];
    for (const word of row) {
      const previous = part.at(-1);
      const gap = previous ? word.x - previous.x - previous.width : 0;
      const endsPrice = previous && /\d[\d.,]*\s*(?:k|đ|d|vnd|₫)?$/i.test(previous.text);
      const nextIsName = /\p{L}/u.test(word.text) && !/^(?:[SML]|XL|k|đ|d|vnd)$/i.test(word.text);
      const headingGap = previous && gap > Math.max(word.height, previous.height) * 5
        && !part.some(w => /\d/.test(w.text)) && !/\d/.test(word.text) && nextIsName;
      if (previous && ((endsPrice && nextIsName && gap > word.height * 1.5) || headingGap)) {
        segments.push({ words: part, x: part[0].x, y: part[0].y }); part = [];
      }
      part.push(word);
    }
    if (part.length) segments.push({ words: part, x: part[0].x, y: part[0].y });
  }
  const typicalHeight = [...words].sort((a, b) => a.height - b.height)[Math.floor(words.length / 2)].height;
  const lanes: typeof segments[] = [];
  for (const part of segments.sort((a, b) => a.x - b.x)) {
    const lane = lanes.find(l => Math.abs(l[0].x - part.x) < typicalHeight * 6);
    if (lane) lane.push(part); else lanes.push([part]);
  }
  return lanes.flatMap((lane, i) => [
    ...(i ? [{ text: "\f" }] : []),
    ...lane.sort((a, b) => a.y - b.y).map(part => ({
      text: part.words.map(w => w.text).join(" "),
      confidence: Math.min(...part.words.map(w => w.confidence)),
    })),
  ]);
}

export function columnCrops(crop: Crop, columns: number): Crop[] {
  const count = Math.max(1, Math.min(3, Math.floor(columns) || 1));
  return Array.from({ length: count }, (_, i) => ({ x: crop.x + crop.width * i / count, y: crop.y, width: crop.width / count, height: crop.height }));
}

export async function prepareOCRImage(file: File, crop: Crop, enhance: boolean): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  try {
    const sx = Math.round(crop.x * bitmap.width), sy = Math.round(crop.y * bitmap.height);
    const sw = Math.max(1, Math.round(crop.width * bitmap.width)), sh = Math.max(1, Math.round(crop.height * bitmap.height));
    const scale = Math.min(2, 2600 / Math.max(sw, sh));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(sw * scale) + 32; canvas.height = Math.round(sh * scale) + 32;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Trình duyệt chưa xử lý được ảnh này.");
    ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, sx, sy, sw, sh, 16, 16, canvas.width - 32, canvas.height - 32);
    if (enhance) {
      const image = ctx.getImageData(16, 16, canvas.width - 32, canvas.height - 32);
      const histogram = new Uint32Array(256);
      for (let i = 0; i < image.data.length; i += 4) {
        const grey = Math.round(.299 * image.data[i] + .587 * image.data[i + 1] + .114 * image.data[i + 2]);
        image.data[i] = grey; histogram[grey]++;
      }
      const pixels = image.data.length / 4;
      const percentile = (fraction: number) => {
        let total = 0;
        for (let i = 0; i < 256; i++) { total += histogram[i]; if (total >= pixels * fraction) return i; }
        return 255;
      };
      const low = percentile(.02), high = percentile(.98), invert = percentile(.5) < 110;
      for (let i = 0; i < image.data.length; i += 4) {
        let value = high > low + 20 ? Math.max(0, Math.min(255, (image.data[i] - low) * 255 / (high - low))) : image.data[i];
        if (invert) value = 255 - value;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
      }
      ctx.putImageData(image, 16, 16);
    }
    return canvas;
  } finally { bitmap.close(); }
}
