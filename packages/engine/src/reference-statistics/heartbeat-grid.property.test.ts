/** Property tests for the heartbeat, grid and frequency statistics (Requirements 8, 9). */
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { frequencyStatistic, gridStatistic, type GridPoint } from "./grid.js";
import { heartbeatStatistic, type HeartbeatReportRow } from "./heartbeat.js";

const ONSET = 1_745_836_380;
const SPAN = 6 * 3600;

const point: fc.Arbitrary<GridPoint> = fc.record({
  t: fc.integer({ min: ONSET - 5 * 3600 - 600, max: ONSET + 3 * 3600 + 600 }),
  v: fc.option(fc.integer({ min: 0, max: 40_000 }), { nil: null }),
});
const report: fc.Arbitrary<HeartbeatReportRow> = fc.record({
  deviceId: fc.integer({ min: 0, max: 12 }).map(String),
  t: fc.integer({ min: ONSET - SPAN, max: ONSET + SPAN }),
});

/** A permutation chosen by the generator, so a failure replays. */
const shuffled = <T>(items: readonly T[], keys: readonly number[]): T[] =>
  items
    .map((item, i) => [item, keys[i] ?? 0] as const)
    .sort((a, b) => a[1] - b[1])
    .map(([item]) => item);

describe("Property: a null never changes minAfter", () => {
  /** **Validates: Requirements 9.1, 9.4** */
  it("adding unpublished points leaves minAfter, the medians and minOverNormal as they were", () => {
    fc.assert(
      fc.property(
        fc.array(point, { maxLength: 60 }),
        fc.array(fc.integer({ min: ONSET - 5 * 3600, max: ONSET + 3 * 3600 - 1 }), {
          maxLength: 20,
        }),
        (points, nullTimes) => {
          const before = gridStatistic(points, ONSET);
          const after = gridStatistic(
            [...points, ...nullTimes.map((t) => ({ t, v: null }))],
            ONSET,
          );
          expect(after.minAfter).toBe(before.minAfter);
          expect(after.medianBefore).toBe(before.medianBefore);
          expect(after.minOverNormal).toBe(before.minOverNormal);
          expect(after.missingAfter).toBeGreaterThanOrEqual(before.missingAfter);
        },
      ),
    );
  });
});

describe("Property: the order of the points never changes a figure", () => {
  /** **Validates: Requirements 8.1, 9.1, 9.6** */
  it("gives the same grid statistic for any permutation", () => {
    fc.assert(
      fc.property(
        fc.array(point, { maxLength: 60 }),
        fc.array(fc.nat(), { minLength: 60, maxLength: 60 }),
        (points, keys) => {
          expect(gridStatistic(shuffled(points, keys), ONSET)).toEqual(
            gridStatistic(points, ONSET),
          );
        },
      ),
    );
  });

  /** **Validates: Requirements 9.6** */
  it("gives the same frequency statistic for any permutation", () => {
    fc.assert(
      fc.property(
        fc.array(point, { maxLength: 60 }),
        fc.array(fc.nat(), { minLength: 60, maxLength: 60 }),
        (points, keys) => {
          expect(frequencyStatistic(shuffled(points, keys), ONSET)).toEqual(
            frequencyStatistic(points, ONSET),
          );
        },
      ),
    );
  });

  /** **Validates: Requirements 8.2, 8.3, 8.6** */
  it("gives the same heartbeat statistic for any permutation", () => {
    fc.assert(
      fc.property(
        fc.array(report, { maxLength: 80 }),
        fc.array(fc.nat(), { minLength: 80, maxLength: 80 }),
        (reports, keys) => {
          expect(heartbeatStatistic(shuffled(reports, keys), 13, ONSET)).toEqual(
            heartbeatStatistic(reports, 13, ONSET),
          );
        },
      ),
    );
  });
});

describe("Property: silentShare is a share", () => {
  /** **Validates: Requirements 8.4, 8.5** */
  it("lies in 0 to 1 whenever it is not null, and is null exactly when nobody reported before", () => {
    fc.assert(
      fc.property(fc.array(report, { maxLength: 80 }), (reports) => {
        const r = heartbeatStatistic(reports, 13, ONSET);
        expect(r.reportingAfter).toBeLessThanOrEqual(r.reportingBefore);
        if (r.silentShare === null) {
          expect(r.reportingBefore).toBe(0);
          expect(r.medianLastReportOffsetSeconds).toBeNull();
        } else {
          expect(r.silentShare).toBeGreaterThanOrEqual(0);
          expect(r.silentShare).toBeLessThanOrEqual(1);
        }
      }),
    );
  });
});
