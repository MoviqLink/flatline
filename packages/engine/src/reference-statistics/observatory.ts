import { median } from "../stats/median.js";
import { round3, SECONDS_AFTER_ONSET, SECONDS_BEFORE_ONSET, SPLIT_BEFORE_ONSET } from "./round.js";

/**
 * Observatory statistic of `reference/METHOD.md` ("Observatory statistic (IODA)"), Requirement 5.
 * Pure: the onset is an argument. Call it once per week offset K in 0..3 with
 * `onset - K * 7 * 86400` (Requirement 5.5).
 */

export interface ObservatorySeries {
  readonly datasource: string;
  /** Time of the first value, UTC epoch seconds. */
  readonly from: number;
  /** Seconds between values. */
  readonly step: number;
  /** `null` is a value the source did not publish. It is dropped, never read as zero. */
  readonly values: readonly (number | null)[];
}

export interface ObservatorySeriesResult {
  readonly datasource: string;
  /** `min(post) / median(pre)` to three decimals; `null` where the method gives no result. */
  readonly ratio: number | null;
}

function present(values: readonly (number | null)[]): number[] {
  return values.filter((v): v is number => v !== null && Number.isFinite(v));
}

/**
 * One result per input series, in input order. A series whose `pre` or `post` is empty, or whose
 * median of `pre` is zero, has the ratio `null`. A series with a step that is not a positive
 * number has no index and also gives `null`.
 */
export function observatoryStatistic(
  series: readonly ObservatorySeries[],
  onset: number,
): readonly ObservatorySeriesResult[] {
  return series.map((s) => ({ datasource: s.datasource, ratio: seriesRatio(s, onset) }));
}

function seriesRatio(s: ObservatorySeries, onset: number): number | null {
  if (!(s.step > 0) || !Number.isFinite(s.from)) return null;
  const index = (t: number): number => Math.max(0, Math.floor((t - s.from) / s.step));
  const iStart = index(onset - SECONDS_BEFORE_ONSET);
  const iSplit = index(onset - SPLIT_BEFORE_ONSET);
  const iEnd = index(onset + SECONDS_AFTER_ONSET);
  const pre = present(s.values.slice(iStart, iSplit));
  const post = present(s.values.slice(iSplit, iEnd));
  if (pre.length === 0 || post.length === 0) return null;
  const m = median(pre) as number;
  if (m === 0) return null;
  return round3(Math.min(...post) / m);
}
