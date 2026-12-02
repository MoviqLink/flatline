import { median } from "../stats/median.js";
import { round3, SECONDS_AFTER_ONSET, SECONDS_BEFORE_ONSET, SPLIT_BEFORE_ONSET } from "./round.js";

/**
 * Grid statistics of `reference/METHOD.md` ("Grid statistics (energy-charts, Red Eléctrica)"),
 * Requirement 9. Pure: the onset is an argument.
 *
 * A null is a value the source did not publish. It is never read as zero: it is left out of the
 * median and the minimum, and counted in `missingAfter` when it falls in `post`. Figures of a
 * Red Eléctrica series pass through as published: no unit conversion and no rescaling
 * (Requirement 34). A value that is not a finite number is treated as not published.
 */

export interface GridPoint {
  /** UTC epoch seconds. */
  readonly t: number;
  /** `null` is a value the source did not publish. */
  readonly v: number | null;
}

export interface GridStatistic {
  readonly medianBefore: number | null;
  readonly minAfter: number | null;
  /** `minAfter / medianBefore` to three decimals; null when a side is empty or the median is 0. */
  readonly minOverNormal: number | null;
  /** Number of null values in `[onset - 30 min, onset + 3 h)`. */
  readonly missingAfter: number;
}

export interface FrequencyStatistic {
  readonly minHz: number;
  /** First second at which `minHz` occurs. */
  readonly minAtUtc: number;
  /** `minAtUtc - onset`. */
  readonly secondsFromOnset: number;
  /** Median of all non-null values of the series. */
  readonly medianHz: number;
}

/** Series of energy-charts that the reference statistic uses, matched by `name`. */
export const ENERGY_CHARTS_SERIES = [
  "Load",
  "Nuclear",
  "Solar",
  "Wind onshore",
  "Fossil gas",
] as const;

function published(v: number | null): v is number {
  return v !== null && Number.isFinite(v);
}

/**
 * Statistic of one level series. `pre` is the published values in `[onset - 5 h, onset - 30 min)`,
 * `post` those in `[onset - 30 min, onset + 3 h)`. The result does not depend on point order.
 */
export function gridStatistic(points: readonly GridPoint[], onset: number): GridStatistic {
  const lo = onset - SECONDS_BEFORE_ONSET;
  const split = onset - SPLIT_BEFORE_ONSET;
  const hi = onset + SECONDS_AFTER_ONSET;
  const pre: number[] = [];
  const post: number[] = [];
  let missingAfter = 0;
  for (const p of points) {
    if (p.t >= lo && p.t < split) {
      if (published(p.v)) pre.push(p.v);
    } else if (p.t >= split && p.t < hi) {
      if (published(p.v)) post.push(p.v);
      else missingAfter += 1;
    }
  }
  const medianBefore = median(pre);
  let minAfter: number | null = null;
  for (const v of post) if (minAfter === null || v < minAfter) minAfter = v;
  const minOverNormal =
    medianBefore === null || minAfter === null || medianBefore === 0
      ? null
      : round3(minAfter / medianBefore);
  return { medianBefore, minAfter, minOverNormal, missingAfter };
}

/**
 * Frequency statistic over every published point of the file. Returns null when the series has
 * no published value: there is no minimum to report, and zero would be a false reading.
 */
export function frequencyStatistic(
  points: readonly GridPoint[],
  onset: number,
): FrequencyStatistic | null {
  let minHz: number | null = null;
  let minAtUtc = 0;
  const values: number[] = [];
  for (const p of points) {
    if (!published(p.v)) continue;
    values.push(p.v);
    if (minHz === null || p.v < minHz || (p.v === minHz && p.t < minAtUtc)) {
      minHz = p.v;
      minAtUtc = p.t;
    }
  }
  const medianHz = median(values);
  if (minHz === null || medianHz === null) return null;
  return { minHz, minAtUtc, secondsFromOnset: minAtUtc - onset, medianHz };
}
