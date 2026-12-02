import { round3 } from "./round.js";

/**
 * Control statistic and settings table of `reference/METHOD.md` ("Control", "Settings table"),
 * Requirement 7. Pure.
 */

export interface ControlQuantiles {
  readonly p50: number;
  readonly p90: number;
  readonly p99: number;
  readonly max: number;
}

/**
 * Quantiles of the peak shares, read from the sorted list `x` of length `n` as `x[floor(n / 2)]`,
 * `x[floor(0.9 n)]`, `x[floor(0.99 n)]` and `x[n - 1]`, each to three decimals. The caller passes
 * only shares that exist (a zone with no Connected probe has none). An empty list has no
 * quantiles: the result is `null`, never zeros.
 */
export function controlStatistic(peakShares: readonly number[]): ControlQuantiles | null {
  const n = peakShares.length;
  if (n === 0) return null;
  const x = [...peakShares].sort((a, b) => a - b);
  const at = (i: number): number => round3(x[Math.min(i, n - 1)] as number);
  return {
    p50: at(Math.floor(n / 2)),
    p90: at(Math.floor(0.9 * n)),
    p99: at(Math.floor(0.99 * n)),
    max: at(n - 1),
  };
}

/** The probe figures of one zone that the settings table reads. */
export interface ZoneProbeFigures {
  readonly cc: string;
  /** Rounded to three decimals, as printed. */
  readonly peakShare: number | null;
  readonly peakDisconnected20min: number;
  readonly operatorsInPeak: number;
  /**
   * When given, the `minShare` condition is read on the share before rounding
   * (`peakDisconnected20min / probesConnected`), which is how the reference applies it: a share
   * of 0.0495 prints as 0.05 and does not meet a `minShare` of 0.05.
   */
  readonly probesConnected?: number;
}

/** One row of the settings table: the three thresholds of a detector setting. */
export interface SettingsRowKey {
  readonly minShare: number;
  readonly minProbes: number;
  readonly minOperators: number;
}

const MIN_SHARES = [0.05, 0.1, 0.2, 0.3] as const;
const PROBE_OPERATOR_PAIRS = [
  [3, 2],
  [5, 3],
] as const;

/** The eight rows of Requirement 7.4, in the order of `reference/expected.json`. */
export const SETTINGS_ROW_KEYS: readonly SettingsRowKey[] = MIN_SHARES.flatMap((minShare) =>
  PROBE_OPERATOR_PAIRS.map(([minProbes, minOperators]) => ({ minShare, minProbes, minOperators })),
);

/** True when a zone meets the three conditions of a row. A zone with no peak share meets none. */
export function meetsRow(zone: ZoneProbeFigures, row: SettingsRowKey): boolean {
  if (zone.peakShare === null) return false;
  const share =
    zone.probesConnected !== undefined && zone.probesConnected > 0
      ? zone.peakDisconnected20min / zone.probesConnected
      : zone.peakShare;
  return (
    share >= row.minShare &&
    zone.peakDisconnected20min >= row.minProbes &&
    zone.operatorsInPeak >= row.minOperators
  );
}

export interface SettingsTableRow extends SettingsRowKey {
  /** Country codes of the affected zones that meet the row, sorted. */
  readonly detected: readonly string[];
  /** Control zones that meet the row. */
  readonly falseAlarms: number;
}

/** The settings table: for every row, the affected zones detected and the control zones alarmed. */
export function settingsTable(
  affected: readonly ZoneProbeFigures[],
  controls: readonly ZoneProbeFigures[],
): readonly SettingsTableRow[] {
  return SETTINGS_ROW_KEYS.map((row) => ({
    ...row,
    detected: affected
      .filter((z) => meetsRow(z, row))
      .map((z) => z.cc)
      .sort(compareStrings),
    falseAlarms: controls.filter((z) => meetsRow(z, row)).length,
  }));
}

/** Code-point order, the same on every machine (no locale). */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
