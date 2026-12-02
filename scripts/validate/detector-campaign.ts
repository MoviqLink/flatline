// The detector over one Event and week, for every zone that the window asks for and for every
// variant of the detector at once. Input is built once per zone and read by every variant, so the
// ablation costs one engine run per variant and not one data load per variant.
import { windowStart } from "./detector-bins.ts";
import { runZoneWindow } from "./detector-run.ts";
import type { RunConfig, RunOptions, ZoneRunSummary } from "./detector-run.ts";
import { loadWindow } from "./detector-sources.ts";
import type { Week } from "./detector-sources.ts";
import { zoneWindow } from "./detector-window.ts";
import type { EventFixtures, FixtureFs } from "./fixture-discovery.ts";

/** A zone with fewer Connected probes is not a control (Requirement 7.1). */
export const MIN_CONNECTED_PROBES = 10;

export interface Variant {
  readonly name: string;
  readonly config: RunConfig;
  readonly withoutIodaRipestat: boolean;
}

/** Which zones a window runs: the Event's Affected_Zones, its Control_Zones, or all zones with probes. */
export type ZoneSelection = "affected" | "controls" | "all";

export interface ZoneResults {
  readonly event: string;
  readonly week: Week;
  readonly zone: string;
  readonly affectedInEvent: boolean;
  /** The summary of each variant by name; absent when the zone has no witness at all. */
  readonly byVariant: Readonly<Record<string, ZoneRunSummary>>;
}

export interface WindowRunResult {
  readonly event: string;
  readonly week: Week;
  readonly zones: readonly ZoneResults[];
  /** Files that were absent; the window did not run (Requirement 47.7). */
  readonly missing: readonly string[];
}

export function zonesOf(
  ev: EventFixtures,
  atlasZones: ReadonlyMap<string, { readonly probes: number }>,
  selection: ZoneSelection,
): string[] {
  const affected = new Set(ev.countries);
  const withProbes = [...atlasZones]
    .filter(([, z]) => z.probes >= MIN_CONNECTED_PROBES)
    .map(([z]) => z);
  const chosen =
    selection === "affected"
      ? [...ev.countries]
      : selection === "controls"
        ? withProbes.filter((z) => !affected.has(z))
        : withProbes;
  return [...new Set(chosen)].sort();
}

export function runWindow(
  fs: FixtureFs,
  ev: EventFixtures,
  onset: number,
  week: Week,
  selection: ZoneSelection,
  variants: readonly Variant[],
  options: RunOptions = {},
): WindowRunResult {
  const sources = loadWindow(fs, ev, week);
  if (sources.missing.length > 0) {
    return { event: ev.event, week, zones: [], missing: sources.missing };
  }
  const start = windowStart(onset, week);
  const affected = new Set(ev.countries);
  const zones: ZoneResults[] = [];
  for (const zone of zonesOf(ev, sources.atlasZones, selection)) {
    const data = sources.data(zone);
    const inputs = new Map<boolean, ReturnType<typeof zoneWindow>>();
    const byVariant: Record<string, ZoneRunSummary> = {};
    for (const v of variants) {
      let input = inputs.get(v.withoutIodaRipestat);
      if (input === undefined) {
        input = zoneWindow(zone, start, data, { withoutIodaRipestat: v.withoutIodaRipestat });
        inputs.set(v.withoutIodaRipestat, input);
      }
      if (input !== null) byVariant[v.name] = runZoneWindow(input, v.config, options);
    }
    zones.push({ event: ev.event, week, zone, affectedInEvent: affected.has(zone), byVariant });
  }
  return { event: ev.event, week, zones, missing: [] };
}
