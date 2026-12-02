/**
 * Median and median absolute deviation (MAD). Pure: no input is changed.
 *
 * The median of an even count is the mean of the two central values, as in
 * `reference/METHOD.md`. An empty input has no median and gives `null`; a caller decides what
 * that means (a missing baseline), it is never read as zero. The input must hold finite numbers.
 */
export function median(values: readonly number[]): number | null {
  const n = values.length;
  if (n === 0) return null;
  const sorted = [...values].sort((x, y) => x - y);
  const mid = n >> 1;
  const upper = sorted[mid] as number;
  if (n % 2 === 1) return upper;
  return ((sorted[mid - 1] as number) + upper) / 2;
}

/**
 * Raw median absolute deviation: the median of `|x - median(x)|`, with no consistency factor.
 * A series that never moves has a MAD of exactly 0, which the callers treat as "no spread".
 * `null` for an empty input.
 */
export function mad(values: readonly number[]): number | null {
  const m = median(values);
  if (m === null) return null;
  return median(values.map((x) => Math.abs(x - m)));
}
