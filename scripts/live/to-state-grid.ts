// The `grid` part: per zone where an operator publishes demand through an adapter, the latest
// demand, the reference it is compared with, their ratio and the last eight hours. Figures come
// from the adapters' observations; a value the source did not publish stays null, never zero.
import type { Fact, GridZone, NoGridFeed } from "@flatline/catalog-types";
import type { LevelObservation } from "@flatline/engine";
import type { ZoneInput } from "../build-catalog/types.ts";
import { OBSERVATORY_WINDOW, sameDayBaseline } from "@flatline/engine";
import type { DetectorSettings } from "@flatline/engine";
import { BIN_SECONDS } from "./fetch-window.ts";
import type { SourceResult } from "./http.ts";

/** The reasons the sources gave for the zones they have no data for, by zone. */
const absentOf = (results: readonly SourceResult[]): Record<string, string> =>
  Object.assign({}, ...results.map((r) => r.absent ?? {})) as Record<string, string>;

const NO_FEED: NoGridFeed = {
  operatorFeed: false,
  note: "No grid operator publishes demand for this zone through a source we read.",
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
}

export function gridOf(
  z: ZoneInput,
  a: GridArgs,
  baseline: { kind: string; weeks: number } | null,
): GridZone | NoGridFeed {
  const { start, settings } = a.input;
  const binSeconds = BIN_SECONDS;
  const retrievedAt = a.now;
  const absentReason = absentOf(a.results)[z.zone];
  const s = demandSeries(z);
  const d = z.descriptors.find((x) => x.family === "grid");
  if (s === null || d === undefined)
    return absentReason === undefined ? NO_FEED : { ...NO_FEED, note: absentReason };
  let last = -1;
  s.values.forEach((v, i) => {
    if (v !== null) last = i;
  });
  if (last < 0) return NO_FEED;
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
    sourceId: s.signal === "real" ? ["ree"] : ["energy-charts"],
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
  };
}
