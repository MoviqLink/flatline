/**
 * The weights of a weighted mean inside one correlation block (Requirements 18.4 and 18.5).
 *
 * Piece 6 (onset) and piece 7 (P(outage)) both take the weighted mean of the families of a
 * block, and they take it from here, so the two recursions can never disagree on a weight.
 */

/** A family counts as having devices expected when the number is finite and above zero. */
function hasDevices(devicesExpected: number): boolean {
  return Number.isFinite(devicesExpected) && devicesExpected > 0;
}

/**
 * One weight per family, in the order given, adding up to one.
 *
 * While at least one family has devices expected, the whole weight is shared among the families
 * that have them, in proportion to their devices expected, and the others get zero. While none
 * has, every family gets `1 / count` (two demand series, for example). An empty block has no
 * weights.
 */
export function blockWeights(devicesExpected: readonly number[]): readonly number[] {
  if (devicesExpected.length === 0) return [];
  const total = devicesExpected.reduce((sum, d) => (hasDevices(d) ? sum + d : sum), 0);
  if (total > 0) return devicesExpected.map((d) => (hasDevices(d) ? d / total : 0));
  return devicesExpected.map(() => 1 / devicesExpected.length);
}
