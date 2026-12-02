/**
 * Piece 3c: evidence from level Witnesses (Requirements 14, 42). Pure.
 *
 * The deviation `y = (v - m) / s` of a value from its baseline, in units of the spread, goes
 * through a local-level Kalman filter. The evidence of the standardised innovation `z` is
 *
 *   E(z) = z² / 2 + ln(√(2π) / D) + ln(Φ(z + D) - Φ(z))        (a drop of size U[0, D])
 *   E₂(z) = ln(½ (e^E(z) + e^E(-z)))                            (frequency: either sign)
 *
 * The gate and the freeze are the two ways an outage is never learnt as normal:
 * - no Episode open: an innovation beyond the gate only predicts (`P ← P⁻`); the filter locks on
 *   again when `S` has grown enough, so no counter is kept;
 * - an Episode open: the Zone keeps the previous committed state (the Frozen_Filter), and the
 *   evidence is judged against the one-step prediction from it, which is not stored.
 */
import type { Baseline } from "../baseline/baseline.js";
import { lnPhiDifference } from "../stats/normal.js";
import type { DetectorSettings } from "../types/settings.js";

const HALF_LN_TWO_PI = 0.9189385332046727;
const LN_TWO = Math.LN2;

export type LevelSettings = Pick<
  DetectorSettings,
  "levelProcessNoise" | "levelMeasurementNoise" | "innovationGate" | "levelDropScale"
>;

/** The committed filter state of one signal in one Zone. No gate counter is kept. */
export interface LevelFilterState {
  /** Filtered deviation, in spread units. */
  readonly x: number;
  /** Its variance, the posterior variance of the last committed step. */
  readonly p: number;
}

export type LevelStatus = "ok" | "missing" | "no_baseline" | "no_spread";

export interface LevelStep {
  /** The state to commit; equal to the input state while an Episode is open. */
  readonly state: LevelFilterState;
  readonly status: LevelStatus;
  /** The deviation `y`, or null when there is none. */
  readonly y: number | null;
  /** The standardised innovation, or null when the Bin gives no evidence. */
  readonly z: number | null;
  /** Nats; 0 for every status except "ok". */
  readonly evidence: number;
  /** True when `|z|` is beyond the gate. */
  readonly gated: boolean;
}

/** A new filter: `x = 0` and the steady-state posterior variance `P = (1 - √q) √q`. */
export function initialLevelState(settings: LevelSettings): LevelFilterState {
  const k = Math.sqrt(settings.levelProcessNoise);
  return { x: 0, p: (1 - k) * k };
}

/** `E(z)` for a drop of unknown size uniform on `[0, D]`; falls strictly as `z` rises. */
export function levelEvidence(z: number, scale: number): number {
  return (z * z) / 2 + HALF_LN_TWO_PI - Math.log(scale) + lnPhiDifference(z, scale);
}

/** `E₂(z)`, even in `z`. The larger exponent is factored out so `e^66` never overflows. */
export function twoSidedEvidence(z: number, scale: number): number {
  const a = levelEvidence(z, scale);
  const b = levelEvidence(-z, scale);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return hi + Math.log1p(Math.exp(lo - hi)) - LN_TWO;
}

/** `(v - m) / s`, or the reason there is none. A null value is missing, never zero. */
export function levelDeviation(
  value: number | null,
  baseline: Baseline | null,
): { readonly y: number | null; readonly status: LevelStatus } {
  if (value === null || !Number.isFinite(value)) return { y: null, status: "missing" };
  if (baseline === null) return { y: null, status: "no_baseline" };
  if (baseline.noSpread || !(baseline.spread > 0)) return { y: null, status: "no_spread" };
  return { y: (value - baseline.median) / baseline.spread, status: "ok" };
}

/**
 * One step of the filter for one Bin. `episodeOpen` is true when an Episode of the Zone is open
 * at the start or at the end of the Bin (the Zone decides, design "Freeze"). `twoSided` selects
 * the frequency evidence. A Bin with no usable deviation predicts only and adds no evidence.
 */
export function levelStep(
  state: LevelFilterState,
  value: number | null,
  baseline: Baseline | null,
  settings: LevelSettings,
  episodeOpen: boolean,
  twoSided = false,
): LevelStep {
  const { y, status } = levelDeviation(value, baseline);
  const pPred = state.p + settings.levelProcessNoise;
  const kept = (s: LevelFilterState): LevelFilterState => (episodeOpen ? state : s);
  const s = pPred + settings.levelMeasurementNoise;
  if (y === null || !(s > 0)) {
    const none = { y, z: null, evidence: 0, gated: false };
    return {
      ...none,
      status: y === null ? status : "missing",
      state: kept({ x: state.x, p: pPred }),
    };
  }
  const nu = y - state.x;
  const z = nu / Math.sqrt(s);
  const D = settings.levelDropScale;
  const evidence = twoSided ? twoSidedEvidence(z, D) : levelEvidence(z, D);
  const gated = Math.abs(z) > settings.innovationGate;
  const gain = pPred / s;
  const next = gated ? { x: state.x, p: pPred } : { x: state.x + gain * nu, p: (1 - gain) * pPred };
  return { state: kept(next), status: "ok", y, z, evidence, gated };
}
