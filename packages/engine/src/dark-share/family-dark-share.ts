/**
 * Piece 4: dark share per Family (Requirement 15). Pure.
 *
 * The Jeffreys posterior of one look at the fleet, fed by a short window of shares:
 *
 *   s̄ = mean of the last M shares k / n since the last cut        (M = darkShareWindowBins)
 *   α = 0.5 + n s̄,   β = 0.5 + n (1 - s̄),   α + β = n + 1
 *   mean = α / (n + 1),   variance = α β / ((n + 1)² (n + 2))
 *
 * The prior Beta(0.5, 0.5) is added at every Bin and never scaled, so it is never forgotten, and
 * `α + β = n + 1` means the estimate never claims more than one look at the fleet. A cut (an
 * Episode opens or closes) empties the window and then the current share is pushed. A Bin with
 * no devices or no count pushes nothing and gives no estimate.
 */
import type { EngineResult } from "../types/errors.js";
import type { DetectorSettings } from "../types/settings.js";
import { darkShareInterval } from "./interval.js";
import type { BetaInterval } from "../stats/beta.js";

type DarkShareSettings = Pick<
  DetectorSettings,
  "darkShareWindowBins" | "intervalLowerQuantile" | "intervalUpperQuantile"
>;

/** The estimate of one Bin. */
export interface DarkShareEstimate {
  /** Beta parameters of the posterior; `alpha + beta` is `n + 1`. */
  readonly alpha: number;
  readonly beta: number;
  readonly mean: number;
  readonly variance: number;
  readonly interval: BetaInterval;
}

export interface DarkShareStep {
  /** The window to keep for the next Bin: at most `M` shares, oldest first. */
  readonly window: readonly number[];
  /** `null` when this Bin had no devices expected or no count: nothing to estimate. */
  readonly estimate: DarkShareEstimate | null;
}

/** The posterior of `n` devices whose windowed share is `share`, with its interval. */
export function darkShareEstimate(
  share: number,
  n: number,
  settings: DarkShareSettings,
): DarkShareEstimate {
  const alpha = 0.5 + n * share;
  const beta = n + 1 - alpha;
  const mean = alpha / (n + 1);
  const variance = (alpha * beta) / ((n + 1) * (n + 1) * (n + 2));
  return { alpha, beta, mean, variance, interval: darkShareInterval(mean, variance, settings) };
}

/**
 * One Bin of piece 4. `k` silent of `n` expected (`k` is `null` when the source gave no count).
 * `cut` is true in the Bin where an Episode opens or closes. A negative, non-integer or
 * `k > n` count is an `out_of_range` error and a non-finite one a `non_finite_input` error.
 */
export function updateFamilyDarkShare(
  window: readonly number[],
  k: number | null,
  n: number,
  cut: boolean,
  settings: DarkShareSettings,
): EngineResult<DarkShareStep> {
  if (!Number.isFinite(n)) return { ok: false, error: { code: "non_finite_input", path: "n" } };
  if (k !== null && !Number.isFinite(k)) {
    return { ok: false, error: { code: "non_finite_input", path: "k" } };
  }
  const base = cut ? [] : window;
  if (k === null || n === 0) return { ok: true, value: { window: base, estimate: null } };
  if (!Number.isInteger(n) || n < 0 || !Number.isInteger(k) || k < 0 || k > n) {
    return { ok: false, error: { code: "out_of_range", path: "k", unit: "count" } };
  }
  const kept = [...base, k / n].slice(-settings.darkShareWindowBins);
  const share = kept.reduce((sum, s) => sum + s, 0) / kept.length;
  return { ok: true, value: { window: kept, estimate: darkShareEstimate(share, n, settings) } };
}
