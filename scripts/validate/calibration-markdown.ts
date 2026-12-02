// Section 10 of `validation/SCOREBOARD.md`: the calibration and the two window lists
// (Requirements 26.14, 26.24, 26.26 to 26.29, 31.5, 31.6, 38.8, 47.3, 47.4). The sentences are
// built from the figures of this run, so they change when the figures change.
import type { WindowRow } from "./calibration.ts";
import { renderGridWitnesses } from "./gate-markdown.ts";
import type { ScoreboardBody } from "./scoreboard.ts";

const f = (x: number | null): string =>
  x === null ? "n/a" : Number.isInteger(x) ? String(x) : x.toFixed(3);

function windowTable(title: string, rows: readonly WindowRow[]): string[] {
  return [
    `### ${title} (${String(rows.length)} windows)`,
    "",
    "| Event | Week | Zones | Zone-hours |",
    "| --- | --- | --- | --- |",
    ...rows.map(
      (r) => `| ${r.event} | ${String(r.week)} | ${String(r.zones)} | ${String(r.zoneHours)} |`,
    ),
    "",
  ];
}

function calibrationLines(sb: ScoreboardBody): string[] {
  const c = sb.calibration;
  const d = sb.detector;
  if (c === undefined || d === undefined) return ["Calibration: not run.", ""];
  if (c.status !== "calibrated") {
    return [`Calibration ${c.status}: no factor is substituted.`, ""];
  }
  const lines = [
    `Calibration factor ${f(c.factor)} from ${f(c.zoneHours)} zone-hours in ${String(c.windows)} windows (weeks 2 and 3). The committed factor is ${f(c.committedFactor)}, ${c.matchesCommitted ? "the same" : "NOT the same"}.`,
    "",
    `The level that fixed the factor is ${f(c.level)}. The calibration windows cross the highest level that still exceeded the budget ${f(c.crossingsThatFixedIt)} times, against a budget of ${f(c.allowedCrossings)} crossings allowed (zone-hours divided by ${f(c.falseAlarmTargetZoneHours)}, rounded down). At the target the windows are expected to hold ${f(c.expectedCrossingsAtTarget)} crossings, so the factor rests on very few crossings, is coarse and is never below 1.`,
    "",
    `The highest the statistic can reach in these windows is ${f(c.maxReachable)} (${f(c.maxBlocksWithData)} Blocks with data, a cap of ${f(c.cap)} per Block); the highest it did reach is ${f(c.maxObservedStatistic)}. ${c.saturated === true ? "The level that fixed the factor equals the highest the statistic can reach, so the factor rests on saturation, not on a level crossed within the budget." : "The level that fixed the factor is below the highest the statistic can reach."}`,
    "",
    `With the committed factor the onset threshold is ${f(c.committedThreshold)} (${f(c.uncalibratedThreshold)} before the factor). The committed detector crosses it ${f(c.crossingsAtCommittedThreshold)} times in the calibration windows, against the same budget of ${f(c.allowedCrossings)} crossings allowed.`,
    "",
    c.baselineSentence,
    "",
    `Zone windows by baseline kind in the calibration windows: hour_of_week ${f(c.baselineKinds.hour_of_week)}, same_day ${f(c.baselineKinds.same_day)}, none ${f(c.baselineKinds.none)}.`,
    "",
  ];
  return lines;
}

export function renderCalibration(sb: ScoreboardBody): string[] {
  const lists = sb.detector?.windows;
  return [
    "## Calibration and measurement windows",
    "",
    ...calibrationLines(sb),
    "Calibration windows carry no false-alarm figure: they fixed the factor, so a rate read on them would be fitted to itself. Measurement windows carry the false-alarm figures.",
    "",
    ...(sb.detector !== undefined && sb.detector.windowProblems.length > 0
      ? ["Problems with the lists:", ...sb.detector.windowProblems.map((p) => `- ${p}`), ""]
      : []),
    ...(lists === undefined
      ? []
      : [
          ...windowTable("Calibration windows", lists.calibration),
          ...windowTable("Measurement windows", lists.measurement),
        ]),
    "### Earlier-week controls",
    "",
    "| Event | Week | Ran | Witnesses |",
    "| --- | --- | --- | --- |",
    ...sb.earlierWeekControls.map(
      (c) =>
        `| ${c.event} | ${String(c.week)} | ${c.ran ? "yes" : "no"} | ${c.witnesses.join(", ")} |`,
    ),
    "",
    ...renderGridWitnesses(sb),
  ];
}
