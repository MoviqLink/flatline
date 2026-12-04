import { regionOf, type Region } from "./country-regions.js";

export interface LocatedSignal {
  readonly longitude: number;
  readonly latitude: number;
  readonly status: "reporting" | "quiet" | "unknown";
}
export interface RegionalCount {
  reporting: number;
  quiet: number;
  unknown: number;
}
const locations = new WeakMap<readonly Region[], Map<string, string | null>>();

/** Regional brightness uses individually observed device states from the displayed interval only. */
export function countRegionalSignals(
  regions: readonly Region[],
  signals: readonly LocatedSignal[],
) {
  const counts = new Map<string, RegionalCount>();
  let cache = locations.get(regions);
  if (!cache) {
    cache = new Map();
    locations.set(regions, cache);
  }
  for (const signal of signals) {
    const key = `${signal.longitude},${signal.latitude}`;
    let id = cache.get(key);
    if (id === undefined) {
      id = regionOf(regions, signal.longitude, signal.latitude)?.id ?? null;
      cache.set(key, id);
    }
    if (id === null) continue;
    const count = counts.get(id) ?? { reporting: 0, quiet: 0, unknown: 0 };
    count[signal.status] += 1;
    counts.set(id, count);
  }
  return counts;
}
