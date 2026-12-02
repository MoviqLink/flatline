// What the scoreboard says about the calibration and about the false-alarm target, computed from
// the detector report of this run (Requirements 26.26 to 26.29). Pure: no setting is read or
// changed here, and no figure is typed.
import type { RateFigure as AccountingRate } from "./control-accounting.ts";
import type { DetectorReport } from "./detector-report.ts";

export interface CalibrationSummary {
  readonly status: "calibrated" | "not run" | "refused";
  /** The factor the calibration windows give; null when the calibration did not run. */
  readonly factor: number | null;
  readonly committedFactor: number;
  readonly matchesCommitted: boolean;
  /** The zone-hours the factor rests on, and how many windows they come from. */
  readonly zoneHours: number | null;
  readonly windows: number;
  /** Upward crossings of the level that fixed the factor, and the budget for that count. */
  readonly crossingsThatFixedIt: number | null;
  readonly allowedCrossings: number | null;
  /** Zone-hours per allowed false alarm, and the crossings the windows are expected to hold at it. */
  readonly falseAlarmTargetZoneHours: number;
  readonly expectedCrossingsAtTarget: number | null;
  /** The level that fixed the factor (the smallest level inside the budget). */
  readonly level: number | null;
  /** The most Blocks with data in one calibration zone window, the cap of one Block, their product. */
  readonly maxBlocksWithData: number;
  readonly cap: number;
  readonly maxReachable: number;
  readonly maxObservedStatistic: number;
  /** True when the level that fixed the factor is the highest the statistic can reach. */
  readonly saturated: boolean | null;
  readonly uncalibratedThreshold: number;
  readonly committedThreshold: number;
  /** Crossings of the committed threshold in the calibration windows, by the committed detector. */
  readonly crossingsAtCommittedThreshold: number;
  readonly baselineKinds: Readonly<Record<"hour_of_week" | "same_day" | "none", number>>;
  readonly baselineSentence: string;
}

const SATURATION_TOLERANCE = 1e-9;

export function calibrationSummary(d: DetectorReport): CalibrationSummary {
  const c = d.calibration;
  const r = c.result;
  const calibrated = r.status === "calibrated";
  const maxReachable = c.maxBlocksWithData * c.uncalibratedCap;
  return {
    status: r.status,
    factor: calibrated ? r.factor : null,
    committedFactor: c.committedFactor,
    matchesCommitted: c.matchesCommitted,
    zoneHours: calibrated ? r.zoneHours : null,
    windows: calibrated ? r.windows.length : 0,
    crossingsThatFixedIt: calibrated ? r.crossingsThatFixedIt : null,
    allowedCrossings: calibrated ? r.allowedCrossings : null,
    falseAlarmTargetZoneHours: c.falseAlarmTarget,
    expectedCrossingsAtTarget: calibrated ? r.zoneHours / c.falseAlarmTarget : null,
    level: calibrated ? r.empiricalThreshold : null,
    maxBlocksWithData: c.maxBlocksWithData,
    cap: c.uncalibratedCap,
    maxReachable,
    maxObservedStatistic: c.maxObservedStatistic,
    saturated: calibrated
      ? r.empiricalThreshold > 0 &&
        r.empiricalThreshold >= maxReachable * (1 - SATURATION_TOLERANCE)
      : null,
    uncalibratedThreshold: c.uncalibratedThreshold,
    committedThreshold: c.committedThreshold,
    crossingsAtCommittedThreshold: c.crossingsAtCommittedThreshold,
    baselineKinds: c.baselineKinds,
    baselineSentence: c.baselineSentence,
  };
}

export type TargetVerdict = "meets" | "does not meet" | "bounded but not verified" | "not run";

export interface FalseAlarmVerdict {
  readonly verdict: TargetVerdict;
  /** The target in zone-hours per false alarm, from the settings. */
  readonly zoneHoursPerAlarm: number;
  readonly targetPer1000: number;
  readonly alarms: number;
  readonly zoneHours: number;
  readonly estimatePer1000: number | null;
  readonly upperLimitPer1000: number | null;
  readonly statement: string;
}

const PHRASE: Readonly<Record<TargetVerdict, string>> = {
  meets: "The detector meets the target: the upper limit is at or below it.",
  "does not meet":
    "The detector does not meet the target: the estimate is above it, and no setting was changed after the measurement windows were run.",
  "bounded but not verified":
    "The target is bounded but not verified: the estimate is at or below it and the upper limit is above it.",
  "not run": "The target could not be checked: there were no control zone-hours.",
};

const f3 = (x: number | null): string => (x === null ? "n/a" : x.toFixed(3));

/**
 * The measured confirmed false-alarm rate against the target, from the numbers alone: "does not
 * meet" when the estimate is above the target, "meets" when even the upper limit is at or below
 * it, and "bounded but not verified" in between.
 */
export function falseAlarmVerdict(
  rate: AccountingRate,
  zoneHoursPerAlarm: number,
): FalseAlarmVerdict {
  const target = 1000 / zoneHoursPerAlarm;
  const est = rate.estimatePer1000;
  const up = rate.upperLimitPer1000;
  const verdict: TargetVerdict =
    rate.status === "not run" || est === null || up === null
      ? "not run"
      : est > target
        ? "does not meet"
        : up <= target
          ? "meets"
          : "bounded but not verified";
  const head = `Confirmed false alarms: ${String(rate.alarms)} in ${String(rate.zoneHours)} zone-hours, estimate ${f3(est)} per 1,000 zone-hours, 95 % upper limit ${f3(up)} per 1,000. Target: ${f3(target)} per 1,000 (1 per ${String(zoneHoursPerAlarm)} zone-hours).`;
  return {
    verdict,
    zoneHoursPerAlarm,
    targetPer1000: target,
    alarms: rate.alarms,
    zoneHours: rate.zoneHours,
    estimatePer1000: est,
    upperLimitPer1000: up,
    statement: `${head} ${PHRASE[verdict]}`,
  };
}
