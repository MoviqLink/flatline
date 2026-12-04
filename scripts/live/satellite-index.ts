import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SATELLITE_LAYER } from "./satellite-source.ts";
import { SATELLITE_MAX_BYTES, SATELLITE_MAX_SIDE, satelliteDimensions } from "./satellite-png.ts";

export const SATELLITE_DIR = "live/satellite";
export const SATELLITE_INDEX = `${SATELLITE_DIR}/index.json`;
export const SATELLITE_AREAS = "scripts/live/satellite-areas.json";
export const DAY = 86_400;
const HOUR = 3600;

export interface NightImage {
  readonly date: string;
  readonly acquiredAt: null;
  readonly retrievedAt: number;
  readonly width: number;
  readonly height: number;
  readonly sha256: string;
}

export interface ImageAttempt {
  readonly date: string;
  readonly at: number;
}

export interface SatelliteIndex {
  readonly generatedBy: { readonly script: string; readonly inputs: readonly string[] };
  readonly layer: string;
  readonly source: "NASA GIBS";
  readonly zones: Record<string, NightImage>;
  readonly attempts: Record<string, ImageAttempt>;
  retryAfter: number;
}

export const isoDate = (at: number): string => new Date(at * 1000).toISOString().slice(0, 10);

// These are request windows after the daily publishing delay. They never stand in for pass times.
export const requestDate = (zone: string, now: number): string =>
  isoDate(now - (zone === "US" ? 18 : 12) * HOUR);
export const priorDate = (date: string): string => isoDate(Date.parse(date) / 1000 - DAY);
export const validDate = (date: unknown): date is string =>
  typeof date === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date)) &&
  isoDate(Date.parse(date) / 1000) === date;
export const satellitePath = (zone: string, date: string): string =>
  `${SATELLITE_DIR}/${zone}-${date}.png`;

export const imageDigest = (bytes: Buffer): string =>
  createHash("sha256").update(bytes).digest("hex");

const goodTime = (time: unknown, now: number): time is number =>
  typeof time === "number" && Number.isSafeInteger(time) && time >= 0 && time <= now;

const goodSize = (i: unknown): i is number =>
  typeof i === "number" && Number.isInteger(i) && i > 0 && i <= SATELLITE_MAX_SIDE;

export function readPreviousSatellite(
  outDir: string,
  layer = SATELLITE_LAYER,
): Partial<SatelliteIndex> {
  try {
    const raw = JSON.parse(
      readFileSync(join(outDir, SATELLITE_INDEX), "utf8"),
    ) as Partial<SatelliteIndex> | null;
    return raw?.layer === layer ? raw : {};
  } catch {
    return {};
  }
}

export function keptAttempt(
  prior: Partial<SatelliteIndex>,
  zone: string,
  now: number,
): ImageAttempt | null {
  const attempt = prior.attempts?.[zone];
  return attempt != null && validDate(attempt.date) && goodTime(attempt.at, now) ? attempt : null;
}

export function keptImage(
  prior: Partial<SatelliteIndex>,
  zone: string,
  outDir: string,
  now: number,
): { image: NightImage; bytes: Buffer } | null {
  const i = prior.zones?.[zone];
  if (
    i == null ||
    !validDate(i.date) ||
    i.date > requestDate(zone, now) ||
    !goodTime(i.retrievedAt, now) ||
    !goodSize(i.width) ||
    !goodSize(i.height) ||
    i.acquiredAt !== null ||
    !/^[a-f0-9]{64}$/.test(i.sha256)
  )
    return null;
  try {
    const p = satellitePath(zone, i.date);
    const bytes = readFileSync(join(outDir, p));
    if (bytes.length > SATELLITE_MAX_BYTES || imageDigest(bytes) !== i.sha256) return null;
    if (!satelliteDimensions(bytes)) return null;
    return {
      image: {
        date: i.date,
        acquiredAt: null,
        retrievedAt: i.retrievedAt,
        width: i.width,
        height: i.height,
        sha256: i.sha256,
      },
      bytes,
    };
  } catch {
    return null;
  }
}

export function satelliteIndex(layer = SATELLITE_LAYER): SatelliteIndex {
  return {
    generatedBy: {
      script: "scripts/live/satellite.ts",
      inputs: [SATELLITE_AREAS, layer],
    },
    layer,
    source: "NASA GIBS",
    zones: {},
    attempts: {},
    retryAfter: 0,
  };
}
