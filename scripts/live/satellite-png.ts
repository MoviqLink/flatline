import { crc32, inflateSync } from "node:zlib";

export const SATELLITE_MAX_SIDE = 1280;
export const SATELLITE_MAX_BYTES = 8 * 1024 * 1024;
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CHANNELS = 4;

/** The WMS's transparent PNG format. Empty or uniform placeholder tiles carry no usable image. */
export function satelliteDimensions(bytes: Buffer): { width: number; height: number } | null {
  if (
    bytes.length < 45 ||
    bytes.length > SATELLITE_MAX_BYTES ||
    !bytes.subarray(0, 8).equals(SIGNATURE) ||
    bytes.toString("ascii", 12, 16) !== "IHDR" ||
    bytes.readUInt32BE(8) !== 13 ||
    crc32(bytes.subarray(12, 29)) !== bytes.readUInt32BE(29)
  )
    return null;
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (
    width < 1 ||
    height < 1 ||
    width > SATELLITE_MAX_SIDE ||
    height > SATELLITE_MAX_SIDE ||
    bytes[24] !== 8 ||
    bytes[25] !== 6 ||
    bytes[26] !== 0 ||
    bytes[27] !== 0 ||
    bytes[28] !== 0
  )
    return null;
  const chunks: Buffer[] = [];
  let ended = false;
  for (let offset = 33; offset + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    const end = offset + length + 12;
    if (
      end > bytes.length ||
      crc32(bytes.subarray(offset + 4, end - 4)) !== bytes.readUInt32BE(end - 4)
    )
      return null;
    if (type === "IDAT") chunks.push(bytes.subarray(offset + 8, end - 4));
    if (type === "IEND") {
      ended = length === 0 && end === bytes.length;
      break;
    }
    offset = end;
  }
  if (!ended || chunks.length === 0) return null;
  const stride = width * CHANNELS + 1;
  try {
    const pixels = inflateSync(Buffer.concat(chunks), { maxOutputLength: stride * height });
    return pixels.length === stride * height && hasImage(pixels, stride) ? { width, height } : null;
  } catch {
    return null;
  }
}

function paeth(a: number, b: number, c: number): number {
  const aim = a + b - c;
  const da = Math.abs(aim - a),
    db = Math.abs(aim - b),
    dc = Math.abs(aim - c);
  if (da <= db && da <= dc) return a;
  return db <= dc ? b : c;
}

function unfilter(pixels: Buffer, stride: number, start: number): boolean {
  const filter = pixels[start] ?? 255;
  if (filter > 4) return false;
  if (filter === 0) return true;
  for (let offset = 1; offset < stride; offset++) {
    const at = start + offset;
    const a = offset > CHANNELS ? (pixels[at - CHANNELS] ?? 0) : 0;
    const b = pixels[at - stride] ?? 0;
    const c = offset > CHANNELS ? (pixels[at - stride - CHANNELS] ?? 0) : 0;
    const prediction =
      filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : paeth(a, b, c);
    pixels[at] = ((pixels[at] ?? 0) + prediction) & 255;
  }
  return true;
}

function hasImage(pixels: Buffer, stride: number): boolean {
  let first: number | undefined;
  let different = false;
  let covered = 0;
  for (let start = 0; start < pixels.length; start += stride) {
    if (!unfilter(pixels, stride, start)) return false;
    for (let at = start + 1; at < start + stride; at += CHANNELS) {
      if ((pixels[at + 3] ?? 0) < 128) continue;
      covered += 1;
      if (different) continue;
      const rgb = pixels.readUIntBE(at, 3);
      if (first === undefined) first = rgb;
      if (rgb !== first) different = true;
    }
  }
  const total = (pixels.length / stride) * ((stride - 1) / CHANNELS);
  return different && covered / total >= 0.9;
}
