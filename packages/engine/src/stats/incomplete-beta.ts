import { lnBeta } from "./gamma.js";
import { log1mexp } from "./log1mexp.js";

const MAX_ITERATIONS = 1000;
const EPSILON = 1e-16;
const TINY = 1e-300;

/** Both tails of the regularised incomplete beta function, as natural logs. */
export interface LnIncompleteBeta {
  /** `ln I_x(a, b)`, the distribution function of Beta(a, b) at `x`. */
  readonly lnI: number;
  /** `ln (1 - I_x(a, b))`, the upper tail, computed without subtracting from 1. */
  readonly lnOneMinusI: number;
}

/**
 * Modified Lentz evaluation of the continued fraction of `I_x(a, b)`
 * (Numerical Recipes, `betacf`). Converges fast for `x < (a + 1) / (a + b + 2)`.
 */
function continuedFraction(x: number, a: number, b: number): number {
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAX_ITERATIONS; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < EPSILON) break;
  }
  return h;
}

/**
 * `ln I_x(a, b)` and `ln (1 - I_x(a, b))` for `0 <= x <= 1` and `a, b > 0`, by continued fraction.
 *
 * The fraction is evaluated on the side where it converges, which is the smaller tail of the two.
 * The other tail is `log1mexp` of it, so both tails stay accurate far out: neither is ever
 * obtained as `1 - (something close to 1)`. Returns NaN for both when an argument is out of range.
 */
export function lnIncompleteBeta(x: number, a: number, b: number): LnIncompleteBeta {
  if (!(a > 0) || !(b > 0) || !(x >= 0) || !(x <= 1))
    return { lnI: Number.NaN, lnOneMinusI: Number.NaN };
  if (x === 0) return { lnI: -Infinity, lnOneMinusI: 0 };
  if (x === 1) return { lnI: 0, lnOneMinusI: -Infinity };
  const lnFront = a * Math.log(x) + b * Math.log1p(-x) - lnBeta(a, b);
  if (x < (a + 1) / (a + b + 2)) {
    const lnI = lnFront + Math.log(continuedFraction(x, a, b)) - Math.log(a);
    return { lnI, lnOneMinusI: log1mexp(Math.min(lnI, 0)) };
  }
  const lnOneMinusI = lnFront + Math.log(continuedFraction(1 - x, b, a)) - Math.log(b);
  return { lnI: log1mexp(Math.min(lnOneMinusI, 0)), lnOneMinusI };
}
