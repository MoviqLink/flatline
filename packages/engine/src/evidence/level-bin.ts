/**
 * Piece 3c, one value per Bin (Requirement 42.8). Pure.
 *
 * Rule for a series that is not sampled once per Bin:
 * - faster than a Bin: the mean of the samples with time in `[t, t + 300)`;
 * - slower than a Bin (hourly, 15 minutes): the value belongs to the one Bin that holds its
 *   timestamp; every other Bin is missing. Nothing is held or interpolated, so one observation is
 *   never counted as several;
 * - a Bin is usable only when it holds at least `binMinCoverage` of the samples a full Bin
 *   would hold, `300 / median spacing`. A null sample is not a sample.
 */
import { BIN_SECONDS } from "../baseline/slot.js";
import { median } from "../stats/median.js";
import type { DetectorSettings } from "../types/settings.js";

export interface LevelSample {
  /** UTC epoch seconds; the start of the sampled interval. */
  readonly t: number;
  /** null = the source did not publish a value. */
  readonly v: number | null;
}

type CoverageSettings = Pick<DetectorSettings, "binMinCoverage">;

/** Median spacing in seconds of the sample times, or null with fewer than two samples. */
export function medianSpacing(samples: readonly LevelSample[]): number | null {
  const times = samples.map((s) => s.t).sort((a, b) => a - b);
  const gaps = times
    .slice(1)
    .map((t, i) => t - (times[i] as number))
    .filter((g) => g > 0);
  return median(gaps);
}

function inBin(samples: readonly LevelSample[], bin: number): number[] {
  const values: number[] = [];
  for (const s of samples) {
    if (s.t >= bin && s.t < bin + BIN_SECONDS && s.v !== null && Number.isFinite(s.v)) {
      values.push(s.v);
    }
  }
  return values;
}

/**
 * The value of the Bin starting at `bin`, or null when the Bin is missing. `expectedPerBin` is the
 * number of samples of a full Bin; by default `300 / median spacing` of the whole series.
 */
export function binValue(
  samples: readonly LevelSample[],
  bin: number,
  settings: CoverageSettings,
  expectedPerBin?: number,
): number | null {
  const spacing = medianSpacing(samples);
  const expected = expectedPerBin ?? (spacing === null ? 1 : BIN_SECONDS / spacing);
  const values = inBin(samples, bin);
  if (values.length === 0 || values.length / expected < settings.binMinCoverage) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Frequency: the largest signed excursion of this Bin from the median of the previous Bin, the
 * earliest second on a tie. Null when either Bin is below the coverage.
 */
export function frequencyBinValue(
  samples: readonly LevelSample[],
  bin: number,
  settings: CoverageSettings,
  expectedPerBin?: number,
): number | null {
  const spacing = medianSpacing(samples);
  const expected = expectedPerBin ?? (spacing === null ? 1 : BIN_SECONDS / spacing);
  const ok = (n: number): boolean => n > 0 && n / expected >= settings.binMinCoverage;
  const previous = inBin(samples, bin - BIN_SECONDS);
  const current = samples
    .filter((s) => s.t >= bin && s.t < bin + BIN_SECONDS && s.v !== null && Number.isFinite(s.v))
    .sort((a, b) => a.t - b.t);
  if (!ok(previous.length) || !ok(current.length)) return null;
  const c = median(previous) as number;
  let best = (current[0] as LevelSample).v as number;
  for (const s of current)
    if (Math.abs((s.v as number) - c) > Math.abs(best - c)) best = s.v as number;
  return best - c;
}

export interface SignalEvidence {
  /** The registry evidence flag. */
  readonly evidence: boolean;
  /** The signal's evidence in this Bin, or null when it has no value. */
  readonly value: number | null;
}

/**
 * The evidence of a Family in a Bin: the equal-weight mean over the signals that carry the
 * evidence flag and have a value. A signal without the flag, or without a value, is left out of
 * the mean (it is not a zero). No such signal gives 0.
 */
export function familyLevelEvidence(signals: readonly SignalEvidence[]): number {
  const used = signals.filter((s) => s.evidence && s.value !== null) as {
    value: number;
  }[];
  if (used.length === 0) return 0;
  return used.reduce((a, s) => a + s.value, 0) / used.length;
}
