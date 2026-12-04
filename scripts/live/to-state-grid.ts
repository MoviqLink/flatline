// The `grid` part: per zone where an operator publishes demand through an adapter, the latest
// demand, the reference it is compared with, their ratio, the last eight hours and, where the
// source lists it, the generation by source (to-state-generation.ts). Figures come
// from the adapters' observations; a value the source did not publish stays null, never zero.
import type { Fact, GridZone, NoGridFeed, StateFile } from "@flatline/catalog-types";
import type { LevelObservation } from "@flatline/engine";
import type { ZoneInput } from "../build-catalog/types.ts";
import { OBSERVATORY_WINDOW, sameDayBaseline } from "@flatline/engine";
import type { DetectorSettings } from "@flatline/engine";
import { BIN_SECONDS } from "./fetch-window.ts";
import type { SourceResult } from "./http.ts";
import { operatorFeeds } from "./sources-operators.ts";
import { generationOf } from "./to-state-generation.ts";
import { electricityOf } from "./to-state-electricity.ts";
import { ENERGY_HISTORY_SECONDS } from "./electricity-window.ts";
import type { ElectricityDetails, InstalledPower } from "./electricity-types.ts";
import type { GenerationMix } from "@flatline/catalog-types";
import { previousElectricity } from "./previous-electricity.ts";

/** The one zone each operator publishes for, for the modules that read this one. */
export { OPERATOR_ZONE } from "./operator-reshape.ts";

/** The reasons the sources gave for the zones they have no data for, by zone. */
const absentOf = (results: readonly SourceResult[]): Record<string, string> =>
  Object.assign({}, ...results.map((r) => r.absent ?? {})) as Record<string, string>;

const NO_FEED: NoGridFeed = {
  operatorFeed: false,
  note: "No demand was observed for this zone in the current window.",
};

function demandSeries(z: ZoneInput): { signal: string; values: (number | null)[] } | null {
  const bySignal = new Map<string, (number | null)[]>();
  z.observations.forEach((list, i) => {
    for (const o of list) {
      if (o.kind !== "level" || o.family !== "grid") continue;
      const lo: LevelObservation = o;
      if (lo.signal !== "real" && lo.signal !== "Load") continue;
      const v =
        bySignal.get(lo.signal) ?? new Array<number | null>(z.observations.length).fill(null);
      v[i] = lo.value;
      bySignal.set(lo.signal, v);
    }
  });
  const pick = bySignal.has("real") ? "real" : bySignal.has("Load") ? "Load" : null;
  return pick === null ? null : { signal: pick, values: bySignal.get(pick) ?? [] };
}

/** What the grid part reads of the snapshot (a StateArgs fits). */
export interface GridArgs {
  readonly input: { readonly start: number; readonly settings: DetectorSettings };
  readonly now: number;
  readonly results: readonly SourceResult[];
  readonly installed?: Readonly<Record<string, InstalledPower>>;
  readonly previous?: StateFile | null;
}

export function gridOf(
  z: ZoneInput,
  a: GridArgs,
  baseline: { kind: string; weeks: number } | null,
): (GridZone | NoGridFeed) & {
  readonly details?: ElectricityDetails;
  readonly generation?: GenerationMix | null;
} {
  const { start, settings } = a.input;
  const binSeconds = BIN_SECONDS;
  const retrievedAt = a.now;
  const absentReason = absentOf(a.results)[z.zone];
  const s = demandSeries(z);
  const d = z.descriptors.find((x) => x.family === "grid");
  const last = s?.values.reduce((index: number, v, i) => (v === null ? index : i), -1) ?? -1;
  const hasDemand = s !== null && d !== undefined && last >= 0;
  const old = previousElectricity(a.previous?.grid[z.zone], a.now, hasDemand);
  const generation =
    generationOf(z.zone, a.results, a.now - ENERGY_HISTORY_SECONDS, a.now) ?? old.generation;
  const current = electricityOf(z.zone, a.results, a.now, hasDemand);
  const details = { ...old.details, ...current };
  const installed = a.installed?.[z.zone];
  const extra =
    installed !== undefined
      ? { details: { ...details, installed } }
      : Object.values(details).some((fact) => fact !== undefined)
        ? { details }
        : {};
  if (!hasDemand) {
    const noFeed = absentReason === undefined ? NO_FEED : { ...NO_FEED, note: absentReason };
    return generation === null ? { ...noFeed, ...extra } : { ...noFeed, ...extra, generation };
  }
  const latest = s.values[last] as number;
  const at = start + last * binSeconds;
  // The reference is the baseline the engine itself holds for this bin; where it has none, none is shown.
  const points = s.values.map((v, i) => ({ t: start + i * binSeconds, v }));
  const outcome = sameDayBaseline(points, at, OBSERVATORY_WINDOW, settings);
  const ref =
    outcome.status === "ok" && outcome.baseline.median !== 0 ? outcome.baseline.median : null;
  const fact = (
    value: number,
    unit: Fact["unit"],
    certainty: Fact["certainty"],
    at: number,
  ): Fact => ({
    value,
    unit,
    sourceId: [s.signal === "real" ? "ree" : (operatorFeeds(a.results)[z.zone] ?? "energy-charts")],
    observedAt: at,
    retrievedAt,
    certainty,
  });
  return {
    operatorFeed: true,
    family: "grid",
    demand: fact(latest, "megawatts", "official", at),
    reference: ref === null ? null : fact(ref, "megawatts", "inferred", at),
    baseline: ref === null ? null : baseline,
    ratio: ref === null ? null : fact(latest / ref, "ratio", "inferred", at),
    series: s.values.map((value, i) => ({ t: start + i * binSeconds, value })),
    generation,
    ...extra,
  };
}
