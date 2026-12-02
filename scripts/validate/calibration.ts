// Calibration of the onset threshold and the two window lists (Requirements 17.3, 17.4, 47).
//
// The factor is read from the Earlier_Week_Control windows of weeks 2 and 3 only. False alarms and
// detection are reported on the Event windows and week 1, so a window is in exactly one list and
// the false-alarm figure is never fitted to itself. Everything here is a pure function of its
// arguments: the detector loop that makes the zone-statistic paths is task 26, and the factor is
// written into the settings only before measurement runs, never by this module.

/** 0 is the Event window; K is the same hours K weeks earlier. */
export type WindowWeek = 0 | 1 | 2 | 3;
export type WindowGroup = "calibration" | "measurement";

export interface WindowRow {
  readonly event: string;
  readonly week: WindowWeek;
  readonly zones: number;
  /** Zones times 8 hours. */
  readonly zoneHours: number;
}

export interface WindowLists {
  readonly calibration: readonly WindowRow[];
  readonly measurement: readonly WindowRow[];
}

/** The only place that assigns a window: weeks 2 and 3 calibrate, the Event and week 1 measure. */
export function windowGroup(week: WindowWeek): WindowGroup {
  return week === 2 || week === 3 ? "calibration" : "measurement";
}

export function windowKey(row: { readonly event: string; readonly week: WindowWeek }): string {
  return `${row.event}/${String(row.week)}`;
}

/** Splits rows into the two lists by `windowGroup`, keeping their order. */
export function buildWindowLists(rows: readonly WindowRow[]): WindowLists {
  return {
    calibration: rows.filter((r) => windowGroup(r.week) === "calibration"),
    measurement: rows.filter((r) => windowGroup(r.week) === "measurement"),
  };
}

/**
 * Every way the lists break Requirement 47.5: a window in both lists, in neither, or twice in one.
 * `pairs` is every `(event, week)` pair that exists. An empty answer means the lists are sound.
 */
export function windowListProblems(
  lists: WindowLists,
  pairs: readonly { readonly event: string; readonly week: WindowWeek }[],
): readonly string[] {
  const problems: string[] = [];
  const seen = new Map<string, WindowGroup>();
  for (const group of ["calibration", "measurement"] as const) {
    for (const row of lists[group]) {
      const key = windowKey(row);
      const before = seen.get(key);
      if (before === group) problems.push(`${key} is twice in the ${group} list`);
      else if (before !== undefined) problems.push(`${key} is in both lists`);
      if (windowGroup(row.week) !== group) problems.push(`${key} is in the wrong list: ${group}`);
      seen.set(key, group);
    }
  }
  for (const pair of pairs) {
    if (!seen.has(windowKey(pair))) problems.push(`${windowKey(pair)} is in neither list`);
  }
  return problems;
}

/** The onset statistic of one zone over one calibration window, one value per five-minute bin. */
export interface ZonePath {
  readonly event: string;
  readonly week: WindowWeek;
  readonly zone: string;
  readonly statistic: readonly number[];
}

export interface CalibrationInput {
  readonly paths: readonly ZonePath[];
  /** Calibration files that could not be read (Requirement 47.7). */
  readonly missingFiles: readonly string[];
  /** The derived threshold, before the factor. */
  readonly threshold: number;
  /** Control zone-hours per allowed false alarm. */
  readonly falseAlarmTarget: number;
}

export type CalibrationResult =
  | {
      readonly status: "calibrated";
      readonly factor: number;
      /** The smallest level that the statistic crosses upward within the budget, or 0. */
      readonly empiricalThreshold: number;
      /** Upward crossings allowed in the calibration windows: `floor(zoneHours / target)`. */
      readonly allowedCrossings: number;
      /** Upward crossings of the highest level that still exceeded the budget (0 if none). */
      readonly crossingsThatFixedIt: number;
      /** Upward crossings at the empirical threshold itself. */
      readonly crossingsAtThreshold: number;
      readonly zoneHours: number;
      readonly windows: readonly { readonly event: string; readonly week: WindowWeek }[];
    }
  | { readonly status: "not run"; readonly missingFiles: readonly string[] }
  | { readonly status: "refused"; readonly reason: string };

/** Bins per hour: the Bin is five minutes (a calendar fact, not a setting). */
const BINS_PER_HOUR = 12;

/** The next representable number above `x` (for a finite `x >= 0`). */
export function nextUp(x: number): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  view.setBigUint64(0, view.getBigUint64(0) + 1n);
  return view.getFloat64(0);
}

/** Upward crossings of `level`: bins where the statistic reaches it from below, starting at 0. */
export function countUpwardCrossings(paths: readonly ZonePath[], level: number): number {
  let count = 0;
  for (const path of paths) {
    let previous = 0;
    for (const value of path.statistic) {
      if (previous < level && value >= level) count += 1;
      previous = value;
    }
  }
  return count;
}

/**
 * The highest level whose upward crossings still exceed `allowed`, or 0 when no level does.
 *
 * Each rise `(previous, current]` is crossed by exactly the levels inside it, so the count at
 * level `x` is the number of rises ending at or above `x` minus those starting at or above it.
 * Two sorted lists and one sweep give the answer without trying every level.
 */
export function highestExceededLevel(paths: readonly ZonePath[], allowed: number): number {
  const ends: number[] = [];
  const starts: number[] = [];
  for (const path of paths) {
    let previous = 0;
    for (const value of path.statistic) {
      if (value > previous) {
        ends.push(value);
        starts.push(previous);
      }
      previous = value;
    }
  }
  ends.sort((a, b) => b - a);
  starts.sort((a, b) => b - a);
  let startsAtOrAbove = 0;
  for (let i = 0; i < ends.length; i += 1) {
    const level = ends[i] ?? 0;
    if (i + 1 < ends.length && ends[i + 1] === level) continue; // take the last of equal values
    while (startsAtOrAbove < starts.length && (starts[startsAtOrAbove] ?? 0) >= level) {
      startsAtOrAbove += 1;
    }
    if (i + 1 - startsAtOrAbove > allowed) return level;
  }
  return 0;
}

/**
 * The calibration factor, `max(1, thr_empirical / thr)` (design, "Calibration factor").
 *
 * `thr_empirical` is the smallest level the statistic reaches upward at most
 * `floor(zoneHours / falseAlarmTarget)` times in the calibration windows. A level the paths reach
 * exactly counts as crossed, as the detector's `>=` does, so it is the next number above the
 * highest level that still exceeds the budget. With that few crossings the factor is coarse, and
 * the result says how many crossings fixed it. Deterministic; reads no file; changes no setting.
 */
export function calibrate(input: CalibrationInput): CalibrationResult {
  if (input.missingFiles.length > 0) {
    return { status: "not run", missingFiles: [...input.missingFiles] };
  }
  if (!(input.threshold > 0) || !(input.falseAlarmTarget > 0)) {
    return { status: "refused", reason: "threshold and falseAlarmTarget must be positive" };
  }
  for (const path of input.paths) {
    if (windowGroup(path.week) !== "calibration") {
      return { status: "refused", reason: `${windowKey(path)} is a measurement window` };
    }
    if (!path.statistic.every((v) => Number.isFinite(v) && v >= 0)) {
      return { status: "refused", reason: `${windowKey(path)} has a statistic that is not >= 0` };
    }
  }
  const bins = input.paths.reduce((sum, p) => sum + p.statistic.length, 0);
  const zoneHours = bins / BINS_PER_HOUR;
  const allowedCrossings = Math.floor(zoneHours / input.falseAlarmTarget + 1e-9);
  const exceeded = highestExceededLevel(input.paths, allowedCrossings);
  const empiricalThreshold = exceeded > 0 ? nextUp(exceeded) : 0;
  const seen = new Set<string>();
  const windows: { event: string; week: WindowWeek }[] = [];
  for (const p of input.paths) {
    if (!seen.has(windowKey(p))) {
      seen.add(windowKey(p));
      windows.push({ event: p.event, week: p.week });
    }
  }
  windows.sort((a, b) => a.event.localeCompare(b.event) || a.week - b.week);
  return {
    status: "calibrated",
    factor: Math.max(1, empiricalThreshold / input.threshold),
    empiricalThreshold,
    allowedCrossings,
    crossingsThatFixedIt: exceeded > 0 ? countUpwardCrossings(input.paths, exceeded) : 0,
    crossingsAtThreshold:
      empiricalThreshold > 0 ? countUpwardCrossings(input.paths, empiricalThreshold) : 0,
    zoneHours,
    windows,
  };
}

const BASELINE_LABEL: Readonly<Record<string, string>> = {
  hour_of_week: "hour-of-week",
  same_day: "same-day",
  none: "no usable",
};

function baselineNames(kinds: readonly string[]): string {
  const names = [...new Set(kinds)].sort().map((k) => BASELINE_LABEL[k] ?? k);
  if (names.length === 0) return "no";
  return names.length === 1
    ? (names[0] ?? "no")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;
}

/**
 * One sentence on whether calibration and measurement ran on the same baseline, built from the
 * baseline kinds that the windows of each group actually used (never a fixed text).
 */
export function baselineStatement(
  calibration: readonly string[],
  measurement: readonly string[],
): string {
  const a = [...new Set(calibration)].sort();
  const b = [...new Set(measurement)].sort();
  const same = a.length === b.length && a.every((k, i) => k === b[i]);
  if (same && a.length === 1) {
    return `Calibration and measurement both used the ${baselineNames(a)} baseline.`;
  }
  if (same) {
    return `Calibration and measurement both used a mix of the ${baselineNames(a)} baselines.`;
  }
  const plural = (names: readonly string[]): string =>
    names.length > 1 ? "baselines" : "baseline";
  return `Calibration used the ${baselineNames(a)} ${plural(a)}; measurement used the ${baselineNames(b)} ${plural(b)}.`;
}
