import type { PowerSeries } from "./power-comparison.ts";
import { liveZone } from "./live-zone.ts";
import { energyChartsServes } from "./energy-charts-coverage.ts";
import { STATE_STALE_SECONDS } from "@flatline/catalog-types";
import type {
  ReplayBundle,
  StateFile,
  StateKind,
  StateLevel,
  StateZone,
} from "@flatline/catalog-types";
import type { Level, ZoneResult, ZoneWitness } from "@flatline/engine";
import type { BuildInput } from "../build-catalog/types.ts";
import { BIN_SECONDS, type LiveWindow } from "./fetch-window.ts";
import type { SourceResult } from "./http.ts";
import type { InstalledPower } from "./electricity-types.ts";
import { answerLines } from "./lines.ts";
import { hasNoReading } from "./no-reading.ts";
import { figuresOf } from "./to-state-figures.ts";
import { OPERATOR_ZONE, gridOf } from "./to-state-grid.ts";
import { devicesOf } from "./to-state-devices.ts";
import { dropsByZone } from "./to-state-drops.ts";
import { sourcesOf } from "./to-state-sources.ts";

export interface StateArgs {
  readonly bundle: ReplayBundle;
  readonly input: BuildInput;
  readonly window: LiveWindow;
  readonly now: number;
  readonly results: readonly SourceResult[];
  readonly externalPower?: readonly PowerSeries[];
  readonly installed?: Readonly<Record<string, InstalledPower>>;
  readonly previous: StateFile | null;
}

const LABEL = {
  electrical: "power",
  internet_disruption: "network",
  undetermined: "undetermined",
} as const;

export function zoneName(zone: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(zone) ?? zone;
  } catch {
    return zone;
  }
}

function couldServe(id: string, zone: string): boolean {
  if (id === "ree" || OPERATOR_ZONE[id] !== undefined) return zone === (OPERATOR_ZONE[id] ?? "ES");
  return id !== "energy-charts" || energyChartsServes(zone);
}

/** First bin of the unbroken run of `level` that ends at the last bin; null at level none. */
function sinceOf(bundle: ReplayBundle, zone: string, level: Level, at: number): number | null {
  if (level === "none") return null;
  let since = at;
  for (let i = bundle.bins.indexOf(at) - 1; i >= 0; i--) {
    const r = bundle.results[zone]?.[String(bundle.bins[i])];
    if (r?.level !== level) break;
    since = bundle.bins[i] as number;
  }
  return since;
}

function kindOf(r: ZoneResult): StateKind | null {
  if (r.kind === null) return null;
  const a = r.attribution;
  return {
    value: r.kind,
    label: LABEL[r.kind],
    statistic: a.statistic,
    lowerThreshold: a.lowerThreshold,
    upperThreshold: a.upperThreshold,
  };
}

/** One zone of the state file, from the engine's result for it at one bin. */
export function zoneOf(
  bundle: ReplayBundle,
  zone: string,
  r: ZoneResult,
  descriptors: readonly ZoneWitness[] = [],
): StateZone {
  const none = hasNoReading(r);
  const lines = answerLines(r, none);
  const missing = bundle.missingWitnesses.filter((id) => couldServe(id, zone));
  const base = { name: zoneName(zone), bin: r.bin, missingWitnesses: missing, ...lines };
  if (none) {
    return {
      ...base,
      level: "no_reading",
      probability: null,
      kind: null,
      darkShare: null,
      darkShareInterval: null,
      since: null,
      recovering: false,
      supportingBlocks: [],
      note: "No reading: no witness answered for this zone. This is not a normal reading.",
    };
  }
  const f = figuresOf(r, descriptors);
  return {
    ...base,
    level: r.level as StateLevel,
    probability: f.probability,
    kind: kindOf(r),
    darkShare: f.darkShare,
    darkShareInterval: f.darkShareInterval,
    since: sinceOf(bundle, zone, r.level, r.bin),
    recovering: r.episode.open && r.episode.recovering,
    supportingBlocks: r.supportingBlocks,
    note: r.provisional
      ? "Provisional: late data inside the late window may still change this."
      : null,
  };
}

export function toState(a: StateArgs): StateFile {
  const last = String(a.window.lastBin);
  const zones: Record<string, StateZone> = {};
  const gridOut: Record<string, StateFile["grid"][string]> = {};
  const tally = { none: 0, watch: 0, confirmed: 0 };
  let noReading = 0;
  for (const z of a.input.zones) {
    const r = a.bundle.results[z.zone]?.[last] as ZoneResult;
    const s = liveZone(a, z, r, zoneOf(a.bundle, z.zone, r, z.descriptors));
    zones[z.zone] = s;
    if (s.level === "no_reading") noReading += 1;
    else tally[s.level] += 1;
    gridOut[z.zone] = gridOf(z, a, r.baselines["grid"] ?? null);
  }
  return {
    reading: {
      generatedAt: new Date(a.now * 1000).toISOString().replace(".000Z", "Z"),
      window: { start: a.window.start, end: a.window.end, binSeconds: BIN_SECONDS },
      staleAfterSeconds: STATE_STALE_SECONDS,
      zonesWatched: a.input.zones.length,
      zonesByLevel: tally,
      zonesNoReading: noReading,
    },
    zones,
    grid: gridOut,
    devices: devicesOf(a.input, a.bundle, a.window.lastBin, a.now, a.results),
    sources: sourcesOf(a.input, a.results, a.previous),
    drops: dropsByZone(a.input, a.bundle.bins, a.now),
  };
}
