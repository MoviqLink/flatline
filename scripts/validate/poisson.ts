// The exact one-sided 95 % upper limit of a Poisson mean (Requirements 26.8, 40.6).
//
// With `k` alarms seen, the upper limit is the mean `λ` for which seeing `k` or fewer has
// probability 0.05, that is `chi-square(0.95; 2 (k + 1)) / 2`. For `k = 0` it is `-ln 0.05`
// = 2.996, which `3 / N` rounds. The rate limit is `λ / N` for `N` zone-hours. The function
// solves the Poisson tail by bisection, so it needs no table and no special function.

const TAIL = 0.05;

/** `P(X <= k)` for a Poisson mean `lambda`, summed term by term. */
export function poissonCdf(k: number, lambda: number): number {
  let term = Math.exp(-lambda);
  let sum = term;
  for (let i = 1; i <= k; i += 1) {
    term *= lambda / i;
    sum += term;
  }
  return sum;
}

/** The mean whose chance of `k` or fewer is 0.05: 2.996 for 0, 4.744 for 1, 6.296 for 2. */
export function poissonUpperMean(k: number): number {
  if (!Number.isInteger(k) || k < 0) throw new RangeError("k must be a non-negative integer");
  let low = 0;
  let high = k + 10 + 5 * Math.sqrt(k + 1);
  for (let i = 0; i < 200; i += 1) {
    const mid = (low + high) / 2;
    if (poissonCdf(k, mid) > TAIL) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** Per 1,000 zone-hours; `zoneHours` must be positive. Never zero, even for `k = 0`. */
export function upperRatePer1000(alarms: number, zoneHours: number): number {
  if (!(zoneHours > 0)) throw new RangeError("zoneHours must be positive");
  return (poissonUpperMean(alarms) / zoneHours) * 1000;
}

/** Fewer zone-hours than this and the target is bounded, not verified (Requirement 26.9). */
export const VERIFIED_ZONE_HOURS = 10_000;
