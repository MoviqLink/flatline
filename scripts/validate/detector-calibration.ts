// The calibration run: the detector with the factor at 1 over the Earlier_Week_Control windows of
// weeks 2 and 3, every zone with at least 10 Connected probes, and the factor from those paths
// only (Requirements 17.4, 47.1, 47.2). It never reads an Event window or week 1.
import { calibrate } from "./calibration.ts";
import type { CalibrationResult, WindowRow, ZonePath } from "./calibration.ts";
import { runWindow } from "./detector-campaign.ts";
import type { Variant } from "./detector-campaign.ts";
import type { EventSpec } from "./detector-inputs.ts";
import type { EventFixtures, FixtureFs } from "./fixture-discovery.ts";

export interface CalibrationRun {
  readonly result: CalibrationResult;
  readonly rows: readonly WindowRow[];
  /** Zone windows by the baseline kind that they used, a Family on hour_of_week counting for it. */
  readonly baselineKinds: Readonly<Record<"hour_of_week" | "same_day" | "none", number>>;
  readonly missingFiles: readonly string[];
  readonly threshold: number;
  readonly falseAlarmTarget: number;
  /** The highest zone statistic seen in the calibration windows (0 when there is none). */
  readonly maxObservedStatistic: number;
  /** The most independent Blocks that had data in one calibration zone window. */
  readonly maxBlocksWithData: number;
}

export function runCalibration(
  fs: FixtureFs,
  fixtures: readonly EventFixtures[],
  events: readonly EventSpec[],
  uncalibrated: Variant,
  threshold: number,
  falseAlarmTarget: number,
): CalibrationRun {
  const paths: ZonePath[] = [];
  const rows: WindowRow[] = [];
  const missing: string[] = [];
  const kinds = { hour_of_week: 0, same_day: 0, none: 0 };
  let maxObserved = 0;
  let maxBlocks = 0;
  for (const ev of events) {
    const fx = fixtures.find((f) => f.event === ev.id);
    if (fx === undefined) continue;
    for (const week of [2, 3] as const) {
      const run = runWindow(fs, fx, ev.onset, week, "all", [uncalibrated]);
      missing.push(...run.missing);
      let zones = 0;
      for (const z of run.zones) {
        const s = z.byVariant[uncalibrated.name];
        if (s === undefined) continue;
        zones += 1;
        maxObserved = Math.max(maxObserved, ...s.statistic);
        maxBlocks = Math.max(maxBlocks, s.blocksWithData.length);
        paths.push({ event: ev.id, week, zone: z.zone, statistic: s.statistic });
        const hour = Object.values(s.baselineKinds).includes("hour_of_week");
        const any = Object.keys(s.baselineKinds).length > 0;
        kinds[hour ? "hour_of_week" : any ? "same_day" : "none"] += 1;
      }
      rows.push({ event: ev.id, week, zones, zoneHours: zones * 8 });
    }
  }
  const result = calibrate({ paths, missingFiles: missing, threshold, falseAlarmTarget });
  return {
    result,
    rows,
    baselineKinds: kinds,
    missingFiles: missing,
    threshold,
    falseAlarmTarget,
    maxObservedStatistic: maxObserved,
    maxBlocksWithData: maxBlocks,
  };
}
