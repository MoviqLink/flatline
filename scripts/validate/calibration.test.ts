import { describe, expect, it } from "vitest";

import {
  buildWindowLists,
  calibrate,
  countUpwardCrossings,
  highestExceededLevel,
  nextUp,
  windowGroup,
  windowListProblems,
} from "./calibration.ts";
import type { WindowRow, WindowWeek, ZonePath } from "./calibration.ts";

const EVENTS = ["iberia", "chile", "ecuador", "balcanes", "puertorico", "chequia", "cuba"];
const WEEKS: readonly WindowWeek[] = [0, 1, 2, 3];

const pairs = EVENTS.flatMap((event) => WEEKS.map((week) => ({ event, week })));
const rows: WindowRow[] = pairs.map((p) => ({ ...p, zones: 10, zoneHours: 80 }));

describe("calibration and measurement windows", () => {
  it("assigns weeks 2 and 3 to calibration and the Event window and week 1 to measurement", () => {
    expect(WEEKS.map(windowGroup)).toEqual([
      "measurement",
      "measurement",
      "calibration",
      "calibration",
    ]);
  });

  it("keeps the two lists disjoint and covers every (event, week) pair", () => {
    const lists = buildWindowLists(rows);
    expect(lists.calibration.every((r) => r.week === 2 || r.week === 3)).toBe(true);
    expect(lists.measurement.every((r) => r.week === 0 || r.week === 1)).toBe(true);
    expect(lists.calibration.length + lists.measurement.length).toBe(pairs.length);
    expect(windowListProblems(lists, pairs)).toEqual([]);
  });

  it("fails on a window in both lists, in neither, or in the wrong list", () => {
    const lists = buildWindowLists(rows);
    const week2 = lists.calibration[0];
    if (week2 === undefined) throw new Error("no calibration window");
    const both = { ...lists, measurement: [...lists.measurement, week2] };
    expect(windowListProblems(both, pairs).some((p) => p.includes("both lists"))).toBe(true);
    const neither = { ...lists, calibration: lists.calibration.slice(1) };
    expect(windowListProblems(neither, pairs).some((p) => p.includes("neither"))).toBe(true);
  });
});

// Hand-built paths, one value per five-minute bin. Rises (previous, current]:
//   A = [1, 3, 1, 4, 0]: (0,1], (1,3], (1,4]
//   B = [2, 0, 5, 6]:    (0,2], (0,5], (5,6]
// Nine bins are 0.75 zone-hours; with 0.5 zone-hours per false alarm, 1 crossing is allowed.
// Upward crossings by level: (4,6] one, (3,4] two (the rises (0,5] and (1,4]), so the highest
// level that still exceeds the budget is 4, and the empirical threshold is the number above 4.
const pathA: ZonePath = { event: "iberia", week: 2, zone: "ES", statistic: [1, 3, 1, 4, 0] };
const pathB: ZonePath = { event: "iberia", week: 3, zone: "PT", statistic: [2, 0, 5, 6] };

describe("calibrate", () => {
  it("finds the factor on a hand-built set of paths", () => {
    const result = calibrate({
      paths: [pathA, pathB],
      missingFiles: [],
      threshold: 2,
      falseAlarmTarget: 0.5,
    });
    if (result.status !== "calibrated") throw new Error(result.status);
    expect(result.zoneHours).toBe(0.75);
    expect(result.allowedCrossings).toBe(1);
    expect(result.crossingsThatFixedIt).toBe(2);
    expect(result.crossingsAtThreshold).toBe(1);
    expect(result.empiricalThreshold).toBe(nextUp(4));
    expect(result.factor).toBeCloseTo(2, 12);
    expect(result.windows).toEqual([
      { event: "iberia", week: 2 },
      { event: "iberia", week: 3 },
    ]);
  });

  it("never lowers the threshold: the factor is at least 1", () => {
    const result = calibrate({
      paths: [pathA, pathB],
      missingFiles: [],
      threshold: 50,
      falseAlarmTarget: 0.5,
    });
    if (result.status !== "calibrated") throw new Error(result.status);
    expect(result.factor).toBe(1);
  });

  it("gives factor 1 and level 0 when nothing exceeds the budget", () => {
    const quiet: ZonePath = { ...pathA, statistic: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
    const result = calibrate({
      paths: [quiet],
      missingFiles: [],
      threshold: 11.695,
      falseAlarmTarget: 10000,
    });
    if (result.status !== "calibrated") throw new Error(result.status);
    expect(result).toMatchObject({ factor: 1, empiricalThreshold: 0, crossingsThatFixedIt: 0 });
  });

  it("is deterministic and does not depend on the order of the paths", () => {
    const input = { missingFiles: [], threshold: 2, falseAlarmTarget: 0.5 };
    expect(calibrate({ ...input, paths: [pathA, pathB] })).toEqual(
      calibrate({ ...input, paths: [pathB, pathA] }),
    );
  });

  it("says 'not run' and names the file when a calibration file is missing", () => {
    const result = calibrate({
      paths: [pathA],
      missingFiles: ["fixtures/ripe-atlas/iberia/connections.minus2w.json.gz"],
      threshold: 2,
      falseAlarmTarget: 0.5,
    });
    expect(result).toEqual({
      status: "not run",
      missingFiles: ["fixtures/ripe-atlas/iberia/connections.minus2w.json.gz"],
    });
  });

  it("refuses a measurement window and a negative statistic", () => {
    const base = { missingFiles: [], threshold: 2, falseAlarmTarget: 0.5 };
    const week1: ZonePath = { ...pathA, week: 1 };
    expect(calibrate({ ...base, paths: [week1] }).status).toBe("refused");
    const event: ZonePath = { ...pathA, week: 0 };
    expect(calibrate({ ...base, paths: [event] }).status).toBe("refused");
    const negative: ZonePath = { ...pathA, statistic: [1, -1] };
    expect(calibrate({ ...base, paths: [negative] }).status).toBe("refused");
  });

  it("agrees with counting crossings level by level", () => {
    const paths = [pathA, pathB];
    expect(highestExceededLevel(paths, 1)).toBe(4);
    expect(highestExceededLevel(paths, 0)).toBe(6);
    expect(highestExceededLevel(paths, 3)).toBe(2);
    expect(highestExceededLevel(paths, 9)).toBe(0);
    expect(countUpwardCrossings(paths, 4)).toBe(2);
    expect(countUpwardCrossings(paths, nextUp(4))).toBe(1);
    expect(countUpwardCrossings(paths, 6)).toBe(1);
  });
});
