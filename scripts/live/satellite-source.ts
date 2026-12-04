import type { FetchDeps } from "./http.ts";
import { SATELLITE_MAX_BYTES, SATELLITE_MAX_SIDE, satelliteDimensions } from "./satellite-png.ts";

export const SATELLITE_LAYER = "VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance";

export interface SatelliteProduct {
  readonly layer: string;
  readonly side: number;
}

export const NIGHT_THUMBNAIL = { layer: SATELLITE_LAYER, side: 320 };
export const NIGHT_DETAIL = { layer: SATELLITE_LAYER, side: SATELLITE_MAX_SIDE };
const SERVICE = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi";
const IMAGE_TIMEOUT_MS = 20_000;

export type SatelliteArea = readonly [west: number, south: number, east: number, north: number];

export function isSatelliteArea(input: unknown): input is SatelliteArea {
  if (!Array.isArray(input) || input.length !== 4) return false;
  const [west, south, east, north]: unknown[] = input;
  return (
    typeof west === "number" &&
    typeof south === "number" &&
    typeof east === "number" &&
    typeof north === "number" &&
    west >= -180 &&
    south >= -90 &&
    east <= 180 &&
    north <= 90 &&
    west < east &&
    south < north
  );
}

export function satelliteSize([west, south, east, north]: SatelliteArea, side: number) {
  const latitude = (south + north) / 2;
  const x = (east - west) * Math.cos((latitude * Math.PI) / 180);
  const y = north - south;
  const scale = side / Math.max(x, y);
  return { width: Math.max(1, Math.round(x * scale)), height: Math.max(1, Math.round(y * scale)) };
}

type ImageResult =
  | {
      readonly kind: "image";
      readonly bytes: Buffer;
      readonly width: number;
      readonly height: number;
    }
  | { readonly kind: "empty" | "source-unavailable" };

async function readCapped(response: Response): Promise<Buffer | null> {
  const length = response.headers.get("content-length");
  const reader = response.body?.getReader();
  if (reader === undefined) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    if (length !== null && Number(length) > SATELLITE_MAX_BYTES) return null;
    for (;;) {
      const current = await reader.read();
      if (current.done) return Buffer.concat(chunks, total);
      total += current.value.byteLength;
      if (total > SATELLITE_MAX_BYTES) return null;
      chunks.push(current.value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function fetchSatelliteImage(
  deps: FetchDeps,
  area: SatelliteArea,
  date: string,
  product: SatelliteProduct,
): Promise<ImageResult> {
  const { width, height } = satelliteSize(area, product.side);
  const q = new URLSearchParams({
    SERVICE: "WMS",
    REQUEST: "GetMap",
    VERSION: "1.1.1",
    SRS: "EPSG:4326",
    BBOX: area.join(","),
    WIDTH: String(width),
    HEIGHT: String(height),
    FORMAT: "image/png",
    STYLES: "",
    TRANSPARENT: "TRUE",
    LAYERS: product.layer,
    TIME: date,
  });
  try {
    const response = await deps.fetch(`${SERVICE}?${q}`, {
      signal: AbortSignal.timeout(Math.min(deps.timeoutMs, IMAGE_TIMEOUT_MS)),
      redirect: "error",
      headers: { accept: "image/png" },
    });
    if (response.status === 403 || response.status === 429 || response.status >= 500) {
      return { kind: "source-unavailable" };
    }
    if (!response.ok || response.headers.get("content-type")?.split(";")[0] !== "image/png")
      return { kind: "empty" };
    const bytes = await readCapped(response);
    if (bytes === null) return { kind: "empty" };
    const dimensions = satelliteDimensions(bytes);
    if (dimensions?.width !== width || dimensions.height !== height) return { kind: "empty" };
    return { kind: "image", bytes, width, height };
  } catch {
    return { kind: "source-unavailable" };
  }
}
