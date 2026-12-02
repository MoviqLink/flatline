// Jobs for the IODA controls files (Requirement 39.7 to 39.9): one multi-country
// response per Event and window, `controls.json` and `controls.minus<K>w.json`.
// The country list of a window comes from the RIPE Atlas probe file of the same window.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { EventEntry, Job } from "./run.ts";

export const CONTROL_MIN_CONNECTED = 10;
export const CONTROL_WEEKS = [0, 1, 2, 3] as const;

const HOUR = 3600;
const WEEK = 7 * 24 * HOUR;

/** `""` for the Event window, `.minus<K>w` for the same hours K weeks earlier. */
export function windowSuffix(k: number): string {
  return k === 0 ? "" : `.minus${String(k)}w`;
}

/** Name of a window as printed in a failure: `event` or `minus2w`. */
export function windowName(k: number): string {
  return k === 0 ? "event" : `minus${String(k)}w`;
}

/**
 * Every country with at least 10 probes of status Connected, sorted. Affected
 * countries are included: the real files hold ES and PT in the Iberia window.
 */
export function controlCountries(archive: unknown): string[] {
  const objects = (archive as { objects?: unknown } | null)?.objects;
  if (!Array.isArray(objects)) throw new Error("probe archive has no `objects` list");
  const counts = new Map<string, number>();
  for (const o of objects as unknown[]) {
    const p = o as { country_code?: unknown; status_name?: unknown } | null;
    if (p?.status_name !== "Connected") continue;
    if (typeof p.country_code !== "string" || !/^[A-Z]{2}$/.test(p.country_code)) continue;
    counts.set(p.country_code, (counts.get(p.country_code) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, n]) => n >= CONTROL_MIN_CONNECTED)
    .map(([cc]) => cc)
    .sort();
}

/** Path of the probe file of a window, relative to the repository root. */
export function probeFileFor(event: EventEntry, k: number): string {
  return `fixtures/ripe-atlas/${event.id}/probes${windowSuffix(k)}.json.gz`;
}

/** Path of the controls file of a window, relative to the repository root. */
export function controlsTargetFor(event: EventEntry, k: number): string {
  return `fixtures/ioda/${event.id}/controls${windowSuffix(k)}.json`;
}

export async function readControlCountries(
  root: string,
  event: EventEntry,
  k: number,
): Promise<string[]> {
  const bytes = await readFile(join(root, probeFileFor(event, k)));
  return controlCountries(JSON.parse(gunzipSync(bytes).toString("utf8")));
}

/** The request for one window, given its country list. */
export function controlsJob(
  event: EventEntry,
  k: number,
  countries: readonly string[],
  host: string,
): Job {
  const onset = Date.parse(event.assumedOnsetUtc) / 1000;
  if (!Number.isFinite(onset)) {
    throw new Error(`events.json: bad assumedOnsetUtc for ${event.id}`);
  }
  const from = onset - 5 * HOUR - k * WEEK;
  const until = onset + 3 * HOUR - k * WEEK;
  return {
    host,
    url:
      `https://${host}/v2/signals/raw/country/${countries.join(",")}` +
      `?from=${String(from)}&until=${String(until)}`,
    target: controlsTargetFor(event, k),
  };
}
