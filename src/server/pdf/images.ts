// Pictures for the PDF: JPEG is embedded as-is (DCTDecode); PNG is decoded to raw pixels
// (Flate) with its transparency as a soft mask. Images arrive as data: URLs from the report editor.
import { inflateSync } from "node:zlib";

export type PdfImage =
  | { kind: "jpeg"; width: number; height: number; components: number; invertCmyk: boolean; bytes: Buffer }
  | { kind: "raw"; width: number; height: number; gray: boolean; pixels: Buffer; alpha: Buffer | null };

export class UnsupportedImageError extends Error {}

/** `data:image/...;base64,...` → bytes and MIME type, or null when it isn't one. */
export function parseDataUrl(url: string): { mime: string; bytes: Buffer } | null {
  const m = /^data:(image\/[a-z0-9.+-]+);base64,/i.exec(url);
  if (!m) return null;
  return { mime: m[1].toLowerCase(), bytes: Buffer.from(url.slice(m[0].length), "base64") };
}

export function decodeImage(bytes: Buffer): PdfImage {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return readJpeg(bytes);
  if (bytes.length > 8 && bytes.readUInt32BE(0) === 0x89504e47) return decodePng(bytes);
  throw new UnsupportedImageError("Only PNG and JPEG pictures can go in the PDF");
}

// ---- JPEG: only the frame header is read ---------------------------------------------

function readJpeg(bytes: Buffer): PdfImage {
  let i = 2;
  let adobe = false;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) throw new UnsupportedImageError("Damaged JPEG");
    const marker = bytes[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      i += 2;
      continue;
    }
    const length = bytes.readUInt16BE(i + 2);
    if (marker === 0xee && bytes.toString("latin1", i + 4, i + 9) === "Adobe") adobe = true;
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      const height = bytes.readUInt16BE(i + 5);
      const width = bytes.readUInt16BE(i + 7);
      const components = bytes[i + 9];
      if (!width || !height || ![1, 3, 4].includes(components)) throw new UnsupportedImageError("Unsupported JPEG");
      return { kind: "jpeg", width, height, components, invertCmyk: components === 4 && adobe, bytes };
    }
    i += 2 + length;
  }
  throw new UnsupportedImageError("Damaged JPEG");
}

// ---- PNG ---------------------------------------------------------------------------------

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

export function decodePng(bytes: Buffer): PdfImage {
  let pos = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette: Buffer | null = null;
  let trns: Buffer | null = null;
  const idat: Buffer[] = [];
  while (pos + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(pos);
    const type = bytes.toString("latin1", pos + 4, pos + 8);
    const data = bytes.subarray(pos + 8, pos + 8 + length);
    pos += 12 + length;
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === "PLTE") palette = data;
    else if (type === "tRNS") trns = data;
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
  }
  const channels = CHANNELS[colorType];
  if (!width || !height || !channels || ![1, 2, 4, 8, 16].includes(depth)) throw new UnsupportedImageError("Unsupported PNG");
  if (interlace) throw new UnsupportedImageError("Interlaced PNG pictures are not supported");
  if (width * height > 40_000_000) throw new UnsupportedImageError("Picture is too large");

  const raw = inflateSync(Buffer.concat(idat));
  const bitsPerPixel = channels * depth;
  const bpp = Math.max(1, Math.ceil(bitsPerPixel / 8));
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  if (raw.length < height * (stride + 1)) throw new UnsupportedImageError("Damaged PNG");

  // Undo the per-row filters.
  const data = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const row = y * stride;
    const prev = row - stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[src + x];
      const a = x >= bpp ? data[row + x - bpp] : 0;
      const b = y > 0 ? data[prev + x] : 0;
      const c = x >= bpp && y > 0 ? data[prev + x - bpp] : 0;
      let out: number;
      switch (filter) {
        case 0: out = v; break;
        case 1: out = v + a; break;
        case 2: out = v + b; break;
        case 3: out = v + ((a + b) >> 1); break;
        case 4: out = v + paeth(a, b, c); break;
        default: throw new UnsupportedImageError("Damaged PNG");
      }
      data[row + x] = out & 0xff;
    }
  }

  // Read one sample (scaled to 0..255).
  const maxValue = (1 << Math.min(depth, 8)) - 1;
  const sample = (y: number, index: number, scale: boolean): number => {
    const row = y * stride;
    if (depth === 8) return data[row + index];
    if (depth === 16) return data[row + index * 2];
    const bit = index * depth;
    const value = (data[row + (bit >> 3)] >> (8 - depth - (bit & 7))) & maxValue;
    return scale ? Math.round((value * 255) / maxValue) : value;
  };

  const gray = colorType === 0 || colorType === 4;
  const out = Buffer.alloc(width * height * (gray ? 1 : 3));
  const alpha = Buffer.alloc(width * height, 255);
  let hasAlpha = false;
  const grayKey = colorType === 0 && trns && trns.length >= 2 ? trns.readUInt16BE(0) : null;
  const rgbKey = colorType === 2 && trns && trns.length >= 6 ? [trns.readUInt16BE(0), trns.readUInt16BE(2), trns.readUInt16BE(4)] : null;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const base = x * channels;
      let a = 255;
      if (colorType === 3) {
        const idx = sample(y, base, false);
        const o = p * 3;
        out[o] = palette?.[idx * 3] ?? 0;
        out[o + 1] = palette?.[idx * 3 + 1] ?? 0;
        out[o + 2] = palette?.[idx * 3 + 2] ?? 0;
        if (trns && idx < trns.length) a = trns[idx];
      } else if (gray) {
        const v = sample(y, base, true);
        out[p] = v;
        if (colorType === 4) a = sample(y, base + 1, true);
        else if (grayKey !== null && (depth === 16 ? data.readUInt16BE(y * stride + x * 2) : sample(y, base, false)) === grayKey) a = 0;
      } else {
        const o = p * 3;
        out[o] = sample(y, base, true);
        out[o + 1] = sample(y, base + 1, true);
        out[o + 2] = sample(y, base + 2, true);
        if (colorType === 6) a = sample(y, base + 3, true);
        else if (rgbKey && depth === 8 && out[o] === rgbKey[0] && out[o + 1] === rgbKey[1] && out[o + 2] === rgbKey[2]) a = 0;
      }
      if (a !== 255) {
        alpha[p] = a;
        hasAlpha = true;
      }
    }
  }
  return { kind: "raw", width, height, gray, pixels: out, alpha: hasAlpha ? alpha : null };
}
