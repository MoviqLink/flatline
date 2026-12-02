/** Kinds of statistic value. `number` is a ratio or share. */
export type StatisticKind = "number" | "count" | "windowStart" | "list";

/** Tolerance for ratios, from `reference/METHOD.md` ("Ratios must match within 0.02"). */
export const RATIO_TOLERANCE = 0.02;

/**
 * Shared by `target` and `compare` so the two tools cannot disagree:
 * counts, window starts and lists match exactly (0); ratios within 0.02.
 */
export function toleranceFor(kind: StatisticKind): number {
  return kind === "number" ? RATIO_TOLERANCE : 0;
}
