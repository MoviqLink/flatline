// One bounded, display-only collection pass alongside a good electricity snapshot.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { FetchDeps } from "./http.ts";
import {
  fetchSatelliteImage,
  isSatelliteArea,
  NIGHT_THUMBNAIL,
  type SatelliteArea,
  type SatelliteProduct,
} from "./satellite-source.ts";
import {
  imageDigest,
  keptAttempt,
  keptImage,
  priorDate,
  readPreviousSatellite,
  requestDate,
  satelliteIndex,
  satellitePath,
  SATELLITE_AREAS,
  SATELLITE_INDEX,
  type NightImage,
} from "./satellite-index.ts";

const REQUEST_BUDGET = 6;
const RETRY_SECONDS = 3600;
const MAX_LOOKBACK_DAYS = 3;

export interface SatelliteOptions {
  readonly root: string;
  readonly outDir: string;
  readonly now: number;
  readonly deps: FetchDeps;
  readonly zones: readonly string[];
  readonly product?: SatelliteProduct;
  readonly copyExisting?: boolean;
}

interface Target {
  readonly zone: string;
  readonly date: string;
  readonly area: SatelliteArea;
}

function areaMap(root: string): Record<string, unknown> {
  try {
    const raw: unknown = JSON.parse(readFileSync(join(root, SATELLITE_AREAS), "utf8"));
    return raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function satelliteFiles(o: SatelliteOptions): Promise<Map<string, string | Buffer>> {
  const files = new Map<string, string | Buffer>();
  const bounds = areaMap(o.root);
  const product = o.product ?? NIGHT_THUMBNAIL;
  const prev = readPreviousSatellite(o.outDir, product.layer);
  const index = satelliteIndex(product.layer);
  const targets: Target[] = [];
  index.retryAfter =
    typeof prev.retryAfter === "number" &&
    prev.retryAfter > o.now &&
    prev.retryAfter <= o.now + RETRY_SECONDS
      ? prev.retryAfter
      : 0;
  for (const zone of o.zones) {
    const area = bounds[zone];
    if (!/^[A-Z]{2}$/.test(zone)) continue;
    const old = keptImage(prev, zone, o.outDir, o.now);
    const day = requestDate(zone, o.now);
    const attempt = keptAttempt(prev, zone, o.now);
    if (old !== null) {
      index.zones[zone] = old.image;
      if (o.copyExisting !== false) files.set(satellitePath(zone, old.image.date), old.bytes);
    }
    if (attempt !== null) index.attempts[zone] = attempt;
    if (!isSatelliteArea(area) || index.retryAfter > o.now || old?.image.date === day) continue;
    if (attempt?.date === day && o.now - attempt.at < RETRY_SECONDS) continue;
    targets.push({ zone, date: day, area });
  }

  targets.sort(
    (a, b) =>
      (index.attempts[a.zone]?.at ?? 0) - (index.attempts[b.zone]?.at ?? 0) ||
      a.zone.localeCompare(b.zone),
  );
  let remaining = REQUEST_BUDGET;
  for (const target of targets) {
    if (remaining <= 0) break;
    const { zone, area, date } = target;
    index.attempts[zone] = { date, at: o.now };
    const current = await fetchSatelliteImage(o.deps, area, date, product);
    remaining -= 1;
    let picked = current;
    let pickedDate = date;
    for (
      let daysBack = 0;
      picked.kind === "empty" &&
      index.zones[zone] === undefined &&
      remaining > 0 &&
      daysBack < MAX_LOOKBACK_DAYS;
      daysBack++
    ) {
      pickedDate = priorDate(pickedDate);
      picked = await fetchSatelliteImage(o.deps, area, pickedDate, product);
      remaining -= 1;
    }
    if (picked.kind === "source-unavailable") {
      index.retryAfter = o.now + RETRY_SECONDS;
      break;
    }
    if (picked.kind !== "image") continue;
    const previous = index.zones[zone];
    if (previous !== undefined) files.delete(satellitePath(zone, previous.date));
    const { width, height } = picked;
    const image: NightImage = {
      date: pickedDate,
      acquiredAt: null,
      retrievedAt: o.now,
      width,
      height,
      sha256: imageDigest(picked.bytes),
    };
    index.zones[zone] = image;
    files.set(satellitePath(zone, image.date), picked.bytes);
  }
  files.set(SATELLITE_INDEX, `${JSON.stringify(index)}\n`);
  return files;
}
