// The `grid` part: per zone where an operator publishes demand through an adapter, the latest
// demand, the reference it is compared with, their ratio and the last eight hours. Figures come
// from the adapters' observations; a value the source did not publish stays null, never zero.
import type { Fact, GridZone, NoGridFeed } from "@flatline/catalog-types";
import type { LevelObservation } from "@flatline/engine";
import type { ZoneInput } from "../build-catalog/types.ts";
import { median } from "./stats.ts";

/** Bins of the same-day window of the reference method: 5 h before the onset, up to 30 min before. */
export const REFERENCE_BINS = 54;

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

export function gridOf(
  z: ZoneInput,
  start: number,
  binSeconds: number,
  retrievedAt: number,
  baseline: { kind: string; weeks: number } | null,
): GridZone | NoGridFeed {
  const s = demandSeries(z);
  const d = z.descriptors.find((x) => x.family === "grid");
  if (s === null || d === undefined) return NO_FEED;
  let last = -1;
  s.values.forEach((v, i) => {
    if (v !== null) last = i;
  });
  const ref = median(s.values.slice(0, REFERENCE_BINS).filter((v): v is number => v !== null));
  const latest = last < 0 ? null : (s.values[last] as number);
  if (latest === null || ref === null || ref === 0) return NO_FEED;
  const fact = (
    value: number,
    unit: Fact["unit"],
    certainty: Fact["certainty"],
    at: number,
  ): Fact => ({
    value,
    unit,
    sourceId: d.sourceIds,
    observedAt: at,
    retrievedAt,
    certainty,
  });
  const at = start + last * binSeconds;
  return {
    operatorFeed: true,
    family: "grid",
    demand: fact(latest, "megawatts", "official", at),
    reference: fact(ref, "megawatts", "inferred", start + (REFERENCE_BINS - 1) * binSeconds),
    baseline,
    ratio: fact(latest / ref, "ratio", "inferred", at),
    series: s.values.map((value, i) => ({ t: start + i * binSeconds, value })),
  };
}
