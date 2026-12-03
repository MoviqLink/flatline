// The watch list: the zones the snapshot reads, and nothing else. At most 30.
import type { Built } from "../build-catalog/types.ts";

export const MAX_ZONES = 30;

/** `raw` is the parsed content of scripts/live/zones.json: a list of ISO 3166-1 alpha-2 codes. */
export function readWatchList(raw: unknown): Built<string[]> {
  if (!Array.isArray(raw))
    return { ok: false, error: "zones.json must be a list of country codes" };
  const bad = raw.find((z) => typeof z !== "string" || !/^[A-Z]{2}$/.test(z));
  if (bad !== undefined)
    return { ok: false, error: `zones.json: ${JSON.stringify(bad)} is not a country code` };
  const zones = [...new Set(raw as string[])].sort();
  if (zones.length > MAX_ZONES) {
    return {
      ok: false,
      error: `the watch list holds ${String(zones.length)} zones; the limit is ${String(MAX_ZONES)}`,
    };
  }
  return { ok: true, value: zones };
}
