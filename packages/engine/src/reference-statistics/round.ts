/**
 * Rounding of `reference/METHOD.md`: three decimals, as the reference analysis rounds them: the
 * nearest decimal to the exact binary value, and on an exact tie the even one (5/16 = 0.3125 is
 * printed 0.312). `toFixed` is exact except on ties, where it takes the larger; an exact tie can
 * only be `j / 16` with `j` odd, so that case is handled apart.
 */
export function round3(x: number): number {
  const sixteenths = x * 16;
  if (Number.isInteger(sixteenths) && Math.abs(sixteenths) % 2 === 1) {
    const scaled = x * 1000; // j x 62.5, exact
    const lower = Math.floor(scaled);
    return (lower % 2 === 0 ? lower : lower + 1) / 1000;
  }
  return Number(x.toFixed(3));
}

/** Window of the reference procedure around an onset: `[onset - 5 h, onset + 3 h)`. */
export const SECONDS_BEFORE_ONSET = 5 * 3600;
export const SECONDS_AFTER_ONSET = 3 * 3600;
/** The split between `pre` and `post` of the level and routing statistics: onset minus 30 min. */
export const SPLIT_BEFORE_ONSET = 30 * 60;
