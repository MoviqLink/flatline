/** Helpers shared by the hindsight tests: a live run and the matching hindsight call. */
import type { ZoneResult } from "../types/zone-result.js";
import type { Bin, Observation } from "../types/witness.js";
import {
  BIN0,
  COUNTS,
  RETRIEVED,
  WITNESSES,
  ZONE,
  deviceObs,
  historyState,
  run,
  settings,
} from "../zone-update.testkit.js";
import { hindsightCurve } from "./hindsight.js";

export const binAt = (i: number): Bin => BIN0 + i * 300;

/** Devices of the atlas family: 100 expected, `silent[i]` silent in bin i. */
export function atlasBin(i: number, silent: number): Observation {
  return deviceObs("ripe-atlas-probes", binAt(i), 100, silent);
}

/**
 * The real-time run: bins 0 to `count - 1` in order, each with the observations that arrived on
 * time. `late` observations are delivered with the last bin, after the late window has passed.
 */
export function liveRun(
  onTime: readonly (readonly Observation[])[],
  late: readonly Observation[],
): { results: ZoneResult[]; rejected: number } {
  let prior = historyState();
  const results: ZoneResult[] = [];
  let rejected = 0;
  for (const [i, obs] of onTime.entries()) {
    const extra = i === onTime.length - 1 ? late : [];
    const u = run(prior, binAt(i), [...obs, ...extra]);
    prior = u.state;
    rejected += u.rejected.length;
    results.push(u.result);
  }
  return { results, rejected };
}

export function hindsightOf(
  lastIndex: number,
  observations: readonly Observation[],
): readonly ZoneResult[] {
  const r = hindsightCurve({
    zone: ZONE,
    descriptors: WITNESSES,
    settings,
    counts: COUNTS,
    snapshot: historyState(),
    lastBin: binAt(lastIndex),
    observations,
    retrievedAt: RETRIEVED,
  });
  if (!r.ok) throw new Error(`hindsight failed: ${JSON.stringify(r.error)}`);
  return r.value;
}

/** A result with the two labels that legitimately differ between a live and a hindsight point. */
export const unlabelled = (r: ZoneResult): ZoneResult => ({
  ...r,
  hindsight: false,
  provisional: false,
});
