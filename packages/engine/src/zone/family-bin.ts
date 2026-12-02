/**
 * What one Family gives one bin: its state, its status and its evidence (steps 1, 3 to 6 and 8 of
 * one update). Pure. The level filters are returned as candidates inside `state`; the zone step
 * commits them or keeps the previous ones once the Episode has been decided (step 10).
 */
import type { BaselineOutcome } from "../baseline/baseline.js";
import type { SourceStatus } from "../evidence/device-evidence.js";
import type { LevelFilterState } from "../evidence/level-evidence.js";
import type { LateObservation } from "../late-data/late-window.js";
import type { DetectorSettings } from "../types/settings.js";
import type { Bin } from "../types/witness.js";
import type { BaselineKind } from "../types/zone-result.js";
import type { FamilyState, StepValue, ZoneWitness } from "./types.js";
import type { AblatablePiece } from "./ablation.js";
import { EMPTY_MEMORY } from "./memory.js";

export type BaselineStatus = "ok" | "no_baseline" | "baseline_too_short" | "no_spread";

/** Everything a Family needs to be stepped, other than its own previous state. */
export interface FamilyContext {
  readonly desc: ZoneWitness;
  readonly bin: Bin;
  /** True when an Episode of the zone is open at the start of the bin. */
  readonly episodeStart: boolean;
  readonly frozen: Readonly<Record<string, BaselineOutcome>> | null;
  readonly settings: DetectorSettings;
  /** The observations of this Family in this bin. */
  readonly obs: readonly LateObservation<StepValue>[];
  readonly slotSeconds: number;
  /** The onset cap, `2 × onsetThreshold`. */
  readonly cusumCap: number;
  /** Pieces replaced by their neutral version (ablation). */
  readonly ablate?: readonly AblatablePiece[];
}

export interface FamilyBin {
  readonly desc: ZoneWitness;
  readonly state: FamilyState;
  readonly status: SourceStatus;
  readonly baselineStatus: BaselineStatus;
  /** The baselines of this bin by key (`family` or `family|signal`), kept when an Episode opens. */
  readonly outcomes: Readonly<Record<string, BaselineOutcome>>;
  readonly baselineInfo: { readonly kind: BaselineKind; readonly weeks: number } | null;
  /** The Family's evidence of this bin; 0 unless the Family is fresh with a usable baseline. */
  readonly evidence: number;
  /** Devices expected and silent (device and heartbeat Families); 0 otherwise. */
  readonly n: number;
  readonly k: number;
  /** Routing: the latest ratio while the Family is fresh, else null. */
  readonly ratio: number | null;
  /** The evidence of an evidence signal is the zone's frequency or demand weight: null = none. */
  readonly hasEvidence: boolean;
}

/** A Family with no history. */
export function emptyFamilyState(): FamilyState {
  return {
    memory: EMPTY_MEMORY,
    signals: {},
    fleetDrift: null,
    darkShareWindow: [],
    cusum: 0,
    cusumLastZeroBin: null,
    gapRings: {},
    newestAt: null,
    lastRatio: null,
  };
}

/** A Family is in the statistics when it is fresh and has a usable baseline. */
export function inStatistics(f: FamilyBin): boolean {
  return f.status === "fresh" && f.baselineStatus === "ok";
}

/** The observation values of one kind in a Family's bin, in key order. */
export function valuesOf<K extends StepValue["kind"]>(
  obs: readonly LateObservation<StepValue>[],
  kind: K,
): { id: string; value: Extract<StepValue, { kind: K }> }[] {
  const out: { id: string; value: Extract<StepValue, { kind: K }> }[] = [];
  for (const o of obs) {
    if (o.value.kind === kind)
      out.push({ id: o.id, value: o.value as Extract<StepValue, { kind: K }> });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** True when the caller reported the source unreachable in this bin. */
export function isUnreachable(obs: readonly LateObservation<StepValue>[]): boolean {
  return valuesOf(obs, "status").some((s) => s.value.unreachable);
}

/** Keep the previous filters (frozen) in `next`. */
export function keepFilters(next: FamilyState, previous: FamilyState): FamilyState {
  const signals = Object.fromEntries(
    Object.entries(next.signals).map(([s, sig]) => {
      const held: LevelFilterState | undefined = previous.signals[s]?.filter;
      return [s, held === undefined ? sig : { ...sig, filter: held }];
    }),
  );
  return { ...next, signals };
}
