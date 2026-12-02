/**
 * `ln(1 - exp(l))` for `l <= 0`, without cancellation near either end. Returns `-Infinity` for
 * `l = 0` and `NaN` for `l > 0`.
 */
export function log1mexp(l: number): number {
  if (l > 0 || Number.isNaN(l)) return Number.NaN;
  if (l === 0) return -Infinity;
  return l > -Math.LN2 ? Math.log(-Math.expm1(l)) : Math.log1p(-Math.exp(l));
}
