/** Piece 1 properties (tasks.md Task 11). */
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import type { SlotWeek } from "../types/slot.js";
import { hourOfWeekBaseline, type Baseline } from "./baseline.js";
import { OBSERVATORY_WINDOW, sameDayBaseline, windowPoints } from "./same-day.js";
import { slotOf } from "./slot.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

const weekArb: fc.Arbitrary<SlotWeek> = fc.record({
  c: fc.integer({ min: 0, max: 100_000 }),
  h: fc.integer({ min: 0, max: 5_000 }),
  silent: fc.constant(null),
  devicesSum: fc.constant(null),
});
const weeksArb = fc.array(weekArb, { minLength: 2, maxLength: 8 });

describe("Piece 1 properties", () => {
  it("**Validates: Requirements 11.1** the baseline does not depend on the order weeks arrive", () => {
    fc.assert(
      fc.property(weeksArb, fc.infiniteStream(fc.nat()), (weeks, stream) => {
        const keys = weeks.map(() => stream.next().value as number);
        const shuffled = weeks
          .map((w, i) => ({ w, k: keys[i] as number, i }))
          .sort((a, b) => a.k - b.k || a.i - b.i)
          .map((x) => x.w);
        const a = hourOfWeekBaseline(weeks, settings) as Baseline;
        const b = hourOfWeekBaseline(shuffled, settings) as Baseline;
        expect(b).toEqual(a);
      }),
    );
  });

  it("**Validates: Requirements 11.1** the median stays between the min and max of the values used", () => {
    fc.assert(
      fc.property(weeksArb, (weeks) => {
        const b = hourOfWeekBaseline(weeks, settings) as Baseline;
        const cs = weeks.map((w) => w.c);
        expect(b.median).toBeGreaterThanOrEqual(Math.min(...cs));
        expect(b.median).toBeLessThanOrEqual(Math.max(...cs));
        expect(b.spread).toBeGreaterThanOrEqual(0);
        expect(b.weeks).toBe(weeks.length);
      }),
    );
  });

  it("**Validates: Requirements 11.11** the same-day baseline never uses the bin being judged", () => {
    const pointsArb = fc.array(
      fc.record({
        t: fc.integer({ min: 0, max: 40 }).map((i) => 1_000_000 + i * 300),
        v: fc.option(fc.integer({ min: 0, max: 1000 }), { nil: null }),
      }),
      { minLength: 0, maxLength: 60 },
    );
    fc.assert(
      fc.property(pointsArb, fc.integer({ min: 0, max: 40 }), fc.integer(), (points, i, junk) => {
        const t = 1_000_000 + i * 300;
        const tampered = points.map((p) => (p.t >= t ? { ...p, v: junk } : p));
        expect(windowPoints(points, t, OBSERVATORY_WINDOW).every((p) => p.t < t)).toBe(true);
        expect(sameDayBaseline(tampered, t, OBSERVATORY_WINDOW, settings)).toEqual(
          sameDayBaseline(points, t, OBSERVATORY_WINDOW, settings),
        );
      }),
    );
  });

  it("**Validates: Requirements 43.1** two Bins whole weeks apart share a slot", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 3_000_000_000 }),
        fc.integer({ min: 0, max: 8 }),
        (t, k) => {
          for (const slot of [300, 3600]) {
            expect(slotOf(t + k * 604_800, slot)).toBe(slotOf(t, slot));
          }
        },
      ),
    );
  });
});
