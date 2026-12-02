/**
 * Hindsight re-run (Requirements 23, 24).
 *
 * After an Episode has closed and every late observation is in, the same update loop
 * (`updateZone`) is run again over the stored bins, from a state snapshot taken before the
 * Episode. Each observation goes into the bin it belongs to, including the ones that were
 * refused as too late when they arrived. No smoother is applied: the curve is what the live
 * loop would have published with complete data. Every point carries `hindsight: true`. The
 * function reads its input only and returns new values, so it cannot replace a figure that was
 * published in real time.
 */
import { BIN_SECONDS } from "../baseline/slot.js";
import type { EngineResult } from "../types/errors.js";
import type { ZoneResult } from "../types/zone-result.js";
import type { FamilyId } from "../types/zone.js";
import type { Bin, HeartbeatReport, Observation } from "../types/witness.js";
import { updateZone } from "../zone-update.js";
import type { UpdateArgs } from "../zone-update.js";
import type { ZoneEngineState } from "../zone/types.js";

export interface HindsightArgs extends Omit<
  UpdateArgs,
  "bin" | "observations" | "reports" | "unreachable" | "retrievedAt"
> {
  /** The zone state before the Episode opened; its `window.nextBin` is the first bin re-run. */
  readonly snapshot: ZoneEngineState;
  /** Last bin of the curve, inclusive. */
  readonly lastBin: Bin;
  /** Every observation of the span, late ones included, each with its own bin. */
  readonly observations: readonly Observation[];
  readonly reports?: readonly HeartbeatReport[];
  /** Families whose source could not be reached, by bin. */
  readonly unreachable?: readonly { readonly family: FamilyId; readonly bin: Bin }[];
  readonly retrievedAt: number;
}

const binOfTime = (t: number): Bin => t - (((t % BIN_SECONDS) + BIN_SECONDS) % BIN_SECONDS);

/** The Hindsight_Curve: one result per bin, from the snapshot's next bin to `lastBin`. */
export function hindsightCurve(a: HindsightArgs): EngineResult<readonly ZoneResult[]> {
  const first = a.snapshot.window.nextBin;
  if (!Number.isFinite(a.lastBin) || a.lastBin < first || a.lastBin % BIN_SECONDS !== 0) {
    return { ok: false, error: { code: "non_finite_input", path: "lastBin" } };
  }
  for (const o of a.observations) {
    if (o.bin < first) {
      return { ok: false, error: { code: "too_late", family: o.family, bin: o.bin } };
    }
  }
  const { snapshot, lastBin, observations, reports, unreachable, ...rest } = a;
  const curve: ZoneResult[] = [];
  let prior: ZoneEngineState = snapshot;
  for (let bin = first; bin <= lastBin; bin += BIN_SECONDS) {
    const r = updateZone({
      ...rest,
      prior,
      bin,
      observations: observations.filter((o) => o.bin === bin),
      reports: (reports ?? []).filter((x) => binOfTime(x.t) === bin),
      unreachable: (unreachable ?? []).filter((u) => u.bin === bin).map((u) => u.family),
    });
    if (!r.ok) return r;
    prior = r.value.state;
    curve.push({ ...r.value.result, provisional: false, hindsight: true });
  }
  return { ok: true, value: curve };
}
