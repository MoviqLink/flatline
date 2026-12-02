import { log1mexp } from "./log1mexp.js";

const HALF_LN_TWO_PI = 0.9189385332046727; // ln(sqrt(2 * pi))
const SERIES_LIMIT = 2; // |z| below this uses the Taylor series, above it the Mills fraction
const MAX_TERMS = 400;
const SMALL_WIDTH = 1e-3; // below this D the mass is read from the density, not from two tails

/** ln of the standard normal density. */
function lnDensity(z: number): number {
  return -0.5 * z * z - HALF_LN_TWO_PI;
}

/** `Phi(z) - 1/2` for `|z| <= SERIES_LIMIT`: every term of the series has the sign of `z`. */
function halfMass(z: number): number {
  const z2 = z * z;
  let term = z;
  let sum = z;
  for (let n = 1; n < MAX_TERMS; n++) {
    term *= z2 / (2 * n + 1);
    sum += term;
    if (Math.abs(term) <= 1e-17 * Math.abs(sum)) break;
  }
  return Math.exp(lnDensity(z)) * sum;
}

/** `ln Q(z)` for `z >= SERIES_LIMIT` by the continued fraction `Q = phi / (z + 1/(z + 2/(z + ...)))`. */
function lnTailByFraction(z: number): number {
  const tiny = 1e-300;
  let f = z;
  let c = z;
  let d = 0;
  for (let k = 1; k <= MAX_TERMS; k++) {
    d = z + k * d;
    if (Math.abs(d) < tiny) d = tiny;
    d = 1 / d;
    c = z + k / c;
    if (Math.abs(c) < tiny) c = tiny;
    const delta = c * d;
    f *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  return lnDensity(z) - Math.log(f);
}

/**
 * `ln (1 - Phi(z))`, the log of the upper tail of the standard normal, for any real `z`.
 * Far in the upper tail it is the Mills ratio (no subtraction from 1). Far in the lower tail
 * the tail is `1 - Q(-z)` with a tiny `Q(-z)`, taken with `log1p`.
 */
export function lnUpperTail(z: number): number {
  if (Number.isNaN(z)) return Number.NaN;
  if (z === Infinity) return -Infinity;
  if (z === -Infinity) return 0;
  if (z >= SERIES_LIMIT) return lnTailByFraction(z);
  if (z <= -SERIES_LIMIT) return Math.log1p(-Math.exp(lnTailByFraction(-z)));
  return Math.log(0.5 - halfMass(z));
}

/**
 * `ln (Phi(z + D) - Phi(z))` for `D > 0`: the log of the normal mass between `z` and `z + D`.
 * It is computed in whichever tail the interval lies, so that neither end loses its precision:
 * above zero as `Q(a) - Q(b)` in log space, below zero by the mirror image, and across zero as
 * the mass of the two halves or as `1 - Q(b) - Q(-a)`. `-Infinity` for `D = 0`, `NaN` for
 * `D < 0` or a NaN argument.
 */
export function lnPhiDifference(z: number, D: number): number {
  if (Number.isNaN(z) || Number.isNaN(D) || D < 0) return Number.NaN;
  if (D === 0) return -Infinity;
  if (D < SMALL_WIDTH) {
    // Midpoint rule with its first correction; subtracting two nearly equal tails would not do.
    const m = z + D / 2;
    return Math.log(D) + lnDensity(m) + Math.log1p((D * D * (m * m - 1)) / 24);
  }
  const b = z + D;
  const result = lnMass(z, b);
  if (Number.isFinite(result)) return result;
  // The two ends round to the same value: use the density at the midpoint, mass = D * phi(mid).
  return Math.log(D) + lnDensity(z + D / 2);
}

/** `ln (Phi(b) - Phi(a))` for `a < b`. */
function lnMass(a: number, b: number): number {
  if (a >= 0) return lnTailDifference(a, b);
  if (b <= 0) return lnTailDifference(-b, -a);
  if (Math.max(b, -a) < SERIES_LIMIT) return Math.log(halfMass(b) - halfMass(a));
  return Math.log1p(-(Math.exp(lnUpperTail(b)) + Math.exp(lnUpperTail(-a))));
}

/** `ln (Q(a) - Q(b))` for `0 <= a < b`, both tails kept in log space. */
function lnTailDifference(a: number, b: number): number {
  const lnA = lnUpperTail(a);
  return lnA + log1mexp(lnUpperTail(b) - lnA);
}
