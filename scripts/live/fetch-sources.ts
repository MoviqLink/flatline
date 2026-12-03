// Every source of the live reading, each with a timeout, each failing alone. A source that does
// not answer gives no payload and is named by `buildBundle` as a missing witness. Nothing from an
// earlier snapshot is carried into this one.
import type { FetchDeps, SourceResult } from "./http.ts";
import type { LiveWindow } from "./fetch-window.ts";
import { fetchAtlas } from "./sources-atlas.ts";
import { fetchEnergyCharts, fetchRee } from "./sources-grid.ts";
import { fetchIodaAndRipestat } from "./sources-ioda.ts";

export const SOURCE_TIMEOUT_MS = 60_000;

async function alone(
  id: string,
  run: () => Promise<SourceResult | SourceResult[]>,
): Promise<SourceResult[]> {
  try {
    const r = await run();
    return Array.isArray(r) ? r : [r];
  } catch (e) {
    const note = e instanceof Error ? e.message : "unexpected error";
    return [{ id, answered: false, files: {}, note }];
  }
}

export async function fetchSources(
  deps: FetchDeps,
  zones: readonly string[],
  window: LiveWindow,
): Promise<SourceResult[]> {
  const parts = await Promise.all([
    alone("ripe-atlas", () => fetchAtlas(deps, zones, window)),
    alone("ioda", () => fetchIodaAndRipestat(deps, zones, window)),
    alone("energy-charts", () => fetchEnergyCharts(deps, zones, window)),
    alone("ree", () => fetchRee(deps, zones, window)),
  ]);
  return parts.flat();
}

/** All payloads of the sources that answered, by fixture path. */
export function filesOf(results: readonly SourceResult[]): Record<string, unknown> {
  return Object.assign({}, ...results.filter((r) => r.answered).map((r) => r.files)) as Record<
    string,
    unknown
  >;
}
