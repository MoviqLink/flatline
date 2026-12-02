// Lanczos approximation with g = 7 and nine coefficients (relative error about 1e-15).
const G = 7;
const COEFFICIENTS: readonly number[] = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
  1.5056327351493116e-7,
]; // prettier-ignore
const HALF_LN_TWO_PI = 0.9189385332046727; // ln(2 * pi) / 2

/**
 * Natural log of the gamma function for real `x > 0` (the only domain the engine needs).
 * Returns `NaN` for `x <= 0` and for NaN. Uses the reflection formula below 0.5 so that very
 * small shapes such as 0.01 stay accurate.
 */
export function lgamma(x: number): number {
  if (!(x > 0)) return Number.NaN;
  if (x === Infinity) return Infinity;
  if (x < 0.5) {
    // Gamma(x) * Gamma(1 - x) = pi / sin(pi x)
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  }
  const z = x - 1;
  let sum = COEFFICIENTS[0] as number;
  for (let i = 1; i < G + 2; i++) sum += (COEFFICIENTS[i] as number) / (z + i);
  const t = z + G + 0.5;
  return HALF_LN_TWO_PI + (z + 0.5) * Math.log(t) - t + Math.log(sum);
}

/** ln B(a, b) = lgamma(a) + lgamma(b) - lgamma(a + b), for `a, b > 0`. */
export function lnBeta(a: number, b: number): number {
  return lgamma(a) + lgamma(b) - lgamma(a + b);
}
