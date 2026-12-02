import { lnIncompleteBeta } from "./incomplete-beta.js";

export interface BetaShape {
  readonly a: number;
  readonly b: number;
}

export interface BetaMoments {
  readonly mean: number;
  readonly variance: number;
}

/** Mean and variance of Beta(a, b). */
export function betaMeanVariance(a: number, b: number): BetaMoments {
  const s = a + b;
  return { mean: a / s, variance: (a * b) / (s * s * (s + 1)) };
}

/**
 * The Beta distribution with the given mean and variance (the Beta match). It exists when the
 * mean lies in the open interval 0 to 1 and the variance is above 0 and below `mean * (1 - mean)`.
 * Otherwise `null`: no Beta fits.
 */
export function betaMatch(mean: number, variance: number): BetaShape | null {
  if (!(mean > 0 && mean < 1)) return null;
  const ceiling = mean * (1 - mean);
  if (!(variance > 0 && variance < ceiling)) return null;
  const nu = ceiling / variance - 1;
  const a = mean * nu;
  const b = (1 - mean) * nu;
  if (!(a > 0 && b > 0) || !Number.isFinite(a) || !Number.isFinite(b)) return null;
  return { a, b };
}

/**
 * Quantile of Beta(a, b) at probability `p`, by bisection on the log distribution function.
 * The comparison runs on the smaller tail (`ln I` for `p <= 1/2`, `ln (1 - I)` above), so a
 * quantile near 0 or near 1 keeps its full relative precision. `NaN` outside `0 <= p <= 1`
 * or for non-positive shapes.
 */
export function betaQuantile(p: number, a: number, b: number): number {
  if (!(p >= 0 && p <= 1) || !(a > 0) || !(b > 0)) return Number.NaN;
  if (p === 0) return 0;
  if (p === 1) return 1;
  const lowerSide = p <= 0.5;
  const target = Math.log(lowerSide ? p : 1 - p);
  // True when the distribution function at x is still below p.
  const tooLow = (x: number): boolean => {
    const t = lnIncompleteBeta(x, a, b);
    return lowerSide ? t.lnI < target : t.lnOneMinusI > target;
  };
  // Bisect on t = ln x, so a quantile of 1e-70 (a small shape) keeps its relative precision.
  let lo = Math.log(Number.MIN_VALUE);
  let hi = 0;
  for (let i = 0; i < 200; i++) {
    const mid = lo + (hi - lo) / 2;
    if (mid <= lo || mid >= hi) break;
    if (tooLow(Math.exp(mid))) lo = mid;
    else hi = mid;
  }
  return Math.exp(lo + (hi - lo) / 2);
}

/** The 90 % interval of a dark-share estimate, from the 5th to the 95th percentile. */
export interface BetaInterval {
  readonly lower: number;
  readonly upper: number;
  /** True when the percentiles excluded the estimate and an end was moved onto it. Not a Fact. */
  readonly intervalWidened: boolean;
  /** True when mean and variance fit no Beta and the interval is the full range 0 to 1. Not a Fact. */
  readonly fullRangeNoBetaFit: boolean;
}

/**
 * The 5th to 95th percentile of the Beta match of `mean` and `variance`, widened until it
 * contains the estimate (the mean) and clamped to 0 to 1. When no Beta fits, the interval is
 * 0 to 1 and `fullRangeNoBetaFit` is true.
 */
export function betaInterval(mean: number, variance: number): BetaInterval {
  const shape = betaMatch(mean, variance);
  if (shape === null) {
    return { lower: 0, upper: 1, intervalWidened: false, fullRangeNoBetaFit: true };
  }
  const q05 = betaQuantile(0.05, shape.a, shape.b);
  const q95 = betaQuantile(0.95, shape.a, shape.b);
  const lower = Math.min(q05, mean);
  const upper = Math.max(q95, mean);
  return {
    lower: Math.max(0, lower),
    upper: Math.min(1, upper),
    intervalWidened: lower < q05 || upper > q95,
    fullRangeNoBetaFit: false,
  };
}
