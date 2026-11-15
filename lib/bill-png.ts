import { drawImageBand, type BillImage } from "./order-image";

// A PNG has one continuous stream of scanlines. Paint tall bills in small bands
// so the browser never needs a full-height canvas or a second image file.
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value >>> 0;
});

function pngChunk(type: string, data: Uint8Array) {
  const chunk = new Uint8Array(data.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(new TextEncoder().encode(type), 4);
  chunk.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < chunk.length - 4; i++) crc = crcTable[(crc ^ chunk[i]) & 255] ^ (crc >>> 8);
  view.setUint32(chunk.length - 4, ~crc);
  return chunk;
}

export async function renderBillPng(canvas: HTMLCanvasElement, image: BillImage, signal: AbortSignal): Promise<Blob> {
  if (image.height <= 4096) {
    drawImageBand(canvas, image, 0, image.height);
    const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
    signal.throwIfAborted();
    if (png) return png;
  }

  let top = 0;
  const rows = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      signal.throwIfAborted();
      const height = Math.min(256, image.height - top);
      const ctx = drawImageBand(canvas, image, top, height);
      const pixels = ctx.getImageData(0, 0, image.width, height).data;
      const stride = image.width * 4;
      const band = new Uint8Array(height * (stride + 1));
      // Each row starts with PNG filter 0 followed by raw RGBA pixels.
      for (let y = 0; y < height; y++) {
        band.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
      }
      controller.enqueue(band);
      top += height;
      if (top === image.height) controller.close();
    },
  });
  const compressed = await new Response(rows.pipeThrough(new CompressionStream("deflate"))).arrayBuffer();
  signal.throwIfAborted();
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, image.width);
  view.setUint32(4, image.height);
  header.set([8, 6], 8); // 8-bit RGBA
  return new Blob([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk("IHDR", header),
    pngChunk("IDAT", new Uint8Array(compressed)), pngChunk("IEND", new Uint8Array()),
  ], { type: "image/png" });
}
