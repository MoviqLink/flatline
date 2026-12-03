/**
 * Piece 1 hand examples (design "Piece 1: Baseline"). The Red Eléctrica example reads the disk:
 * it is a test, not engine source.
 */
/// <reference types="node" />
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import type { SlotWeek } from "../types/slot.js";
import { hourOfWeekBaseline, pooledSilenceRate, widen, type Baseline } from "./baseline.js";
import { pushWeek, slideWindow, summariseSlot } from "./ring.js";
import { resolveBaseline } from "./resolve.js";
import { OBSERVATORY_WINDOW, sameDayBaseline, sameDayWindowFor } from "./same-day.js";
import { slotOf, slotSecondsFor, slotsPerWeek } from "./slot.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

const level = (c: number, h: number): SlotWeek => ({ c, h, silent: null, devicesSum: null });
const weeksOf = (cs: number[], hs: number[]): SlotWeek[] => cs.map((c, i) => level(c, hs[i] ?? 0));

describe("slot arithmetic (Requirement 43.1)", () => {
  it("counts slots from Monday 00:00 UTC", () => {
    const t = 1745836500; // Monday 2025-04-28 10:35 UTC
    expect(slotOf(t, 3600)).toBe(10);
    expect(slotOf(t, 300)).toBe(127);
    expect(slotsPerWeek(3600)).toBe(168);
    expect(slotsPerWeek(300)).toBe(2016);
    expect(slotOf(t + 604_800, 300)).toBe(127);
  });
  it("a 5-minute slot tells the top-of-hour bin from the next; a 1-hour slot does not", () => {
    const top = 1745838000; // 11:00 UTC Monday
    expect(slotOf(top, 300)).not.toBe(slotOf(top + 300, 300));
    expect(slotOf(top, 3600)).toBe(slotOf(top + 300, 3600));
  });
  it("gives one hour by default and five minutes to radio only", () => {
    expect(slotSecondsFor("radio", settings)).toBe(300);
    expect(slotSecondsFor("citizen-sensors", settings)).toBe(3600);
    expect(slotSecondsFor("ioda-active-probing", settings)).toBe(3600);
  });
});

describe("Hour_Of_Week_Baseline", () => {
  const eight = weeksOf([196, 198, 190, 201, 199, 197, 150, 200], [3, 2, 3, 4, 3, 2, 3, 3]);

  it("eight weeks: median 197.5, spread 5.3456, the chronic week barely moves it", () => {
    const b = hourOfWeekBaseline(eight, settings) as Baseline;
    expect(b.kind).toBe("hour_of_week");
    expect(b.weeks).toBe(8);
    expect(b.median).toBe(197.5);
    expect(b.spread).toBeCloseTo(5.3456, 3);
    expect(b.widened).toBe(false);
    const between = 1.4826 * 2.0;
    expect(between).toBeCloseTo(2.9652, 4);
  });
  it("widen(w) is 1 at 8 weeks and 1.2216 at 2", () => {
    expect(widen(8, settings)).toBe(1);
    expect(widen(2, settings)).toBeCloseTo(1.2216, 4);
    expect(widen(3, settings)).toBeCloseTo(1.1285, 4);
  });
  it("three weeks: spread 5.5660, widened, kind hour_of_week, weeks 3", () => {
    const b = hourOfWeekBaseline(weeksOf([196, 198, 190], [3, 3, 3]), settings) as Baseline;
    expect(b.median).toBe(196);
    expect(b.spread).toBeCloseTo(5.566, 3);
    expect(b.weeks).toBe(3);
    expect(b.widened).toBe(true);
  });
  it("one week gives no hour-of-week baseline: the caller falls back to the same day", () => {
    expect(hourOfWeekBaseline(weeksOf([196], [3]), settings)).toBeNull();
    expect(hourOfWeekBaseline([], settings)).toBeNull();
  });
  it("uses only the last 8 weeks", () => {
    const nine = [level(1000, 0), ...eight];
    expect((hourOfWeekBaseline(nine, settings) as Baseline).median).toBe(197.5);
  });
  it("a constant series has zero spread and says so", () => {
    const b = hourOfWeekBaseline(weeksOf([50, 50, 50], [0, 0, 0]), settings) as Baseline;
    expect(b.spread).toBe(0);
    expect(b.noSpread).toBe(true);
  });
});

describe("pooled p0 and the chronic mass disconnection artefact", () => {
  const dev = (n: number, silent: number): SlotWeek => ({
    c: n,
    h: null,
    silent,
    devicesSum: n * 12,
  });
  it("is (silent + 0.5) / (devices + 1)", () => {
    expect(pooledSilenceRate(0, 3)).toBeCloseTo(0.125, 12);
    expect(pooledSilenceRate(3, 11)).toBeCloseTo(3.5 / 12, 12);
  });
  it("a chronic zone has its own high p0, so a share that is normal there is not above it", () => {
    const normal = [dev(200, 40), dev(200, 36), dev(200, 44)]; // about 1.7 % silent
    const chronic = [dev(200, 1100), dev(200, 1000), dev(200, 1200)]; // about 46 % silent
    const pn = (hourOfWeekBaseline(normal, settings) as Baseline).p0 as number;
    const pc = (hourOfWeekBaseline(chronic, settings) as Baseline).p0 as number;
    expect(pn).toBeLessThan(0.02);
    expect(pc).toBeGreaterThan(0.4);
    const observedShare = 0.4;
    expect(observedShare).toBeGreaterThan(pn); // would be an outage with a global constant
    expect(observedShare).toBeLessThan(pc); // is normal against the zone's own baseline
  });
  it("expected devices follow the fleet drift", () => {
    const b = hourOfWeekBaseline([dev(100, 5), dev(100, 5)], settings, 1.1) as Baseline;
    expect(b.expected).toBeCloseTo(110, 9);
  });
});

describe("Same_Day_Baseline", () => {
  const t = 1745836500;
  const ree = JSON.parse(
    readFileSync(
      fileURLToPath(new URL("../../../../fixtures/ree/iberia/demand.json", import.meta.url)),
      "utf8",
    ),
  ) as { values: { timestamp: number; real: number | null }[] };
  const points = ree.values.map((r) => ({ t: r.timestamp, v: r.real }));

  it("Iberian Red Eléctrica: median 28,173.5 MW, spread 875.48 MW, deviation -30.1 at 10:35", () => {
    const out = sameDayBaseline(points, t, OBSERVATORY_WINDOW, settings);
    expect(out.status).toBe("ok");
    const b = (out as { baseline: Baseline }).baseline;
    expect(b.kind).toBe("same_day");
    expect(b.weeks).toBe(0);
    expect(b.median).toBe(28173.5);
    expect(b.spread).toBeCloseTo(875.48, 2);
    const judged = points.find((p) => p.t === t)?.v as number;
    expect(judged).toBe(1785);
    expect((judged - b.median) / b.spread).toBeCloseTo(-30.14, 1);
  });
  it("cold start falls back to the same day and says so", () => {
    const out = resolveBaseline(
      {
        ring: undefined,
        points,
        window: sameDayWindowFor("grid"),
        t,
        episodeOpen: false,
        frozen: null,
      },
      settings,
    );
    expect(out.status === "ok" && out.baseline.kind).toBe("same_day");
    expect(out.status === "ok" && out.baseline.weeks).toBe(0);
  });
  it("with two earlier weeks the hour-of-week baseline wins", () => {
    const ring = { weeks: weeksOf([10, 12], [1, 1]) };
    const out = resolveBaseline(
      { ring, points, window: sameDayWindowFor("grid"), t, episodeOpen: false, frozen: null },
      settings,
    );
    expect(out.status === "ok" && out.baseline.kind).toBe("hour_of_week");
    expect(out.status === "ok" && out.baseline.weeks).toBe(2);
  });
  it("fewer than 4 values is too short; none is no baseline", () => {
    const few = points.filter((p) => p.t >= 1745827200 && p.t < 1745827200 + 3 * 300);
    expect(sameDayBaseline(few, t, OBSERVATORY_WINDOW, settings)).toEqual({
      status: "baseline_too_short",
      bins: 3,
    });
    expect(sameDayBaseline([], t, OBSERVATORY_WINDOW, settings)).toEqual({ status: "no_baseline" });
    expect(sameDayBaseline([{ t: t - 600, v: null }], t, OBSERVATORY_WINDOW, settings).status).toBe(
      "no_baseline",
    );
  });
  it("a window that never moves has no spread", () => {
    const flat = [0, 1, 2, 3, 4].map((i) => ({ t: t - 16_200 + i * 2700, v: 7 }));
    const out = sameDayBaseline(flat, t, OBSERVATORY_WINDOW, settings);
    expect(out.status === "ok" && out.baseline.noSpread).toBe(true);
  });
  it("a Family with no defined window has no baseline", () => {
    const out = resolveBaseline(
      {
        ring: undefined,
        points,
        window: sameDayWindowFor("nonsense"),
        t,
        episodeOpen: false,
        frozen: null,
      },
      settings,
    );
    expect(out).toEqual({ status: "no_baseline" });
  });
});

describe("freeze while an Episode is open (Requirement 11.10)", () => {
  it("leaves the ring and the same-day window unchanged and reuses the opening baseline", () => {
    const ring = { weeks: weeksOf([10, 12], [1, 1]) };
    const week = level(0, 0);
    expect(pushWeek(ring, week, true, settings)).toEqual(ring);
    expect(pushWeek(ring, week, false, settings).weeks).toHaveLength(3);
    const pts = [{ t: 0, v: 1 }];
    expect(slideWindow(pts, { t: 300, v: 0 }, OBSERVATORY_WINDOW, true)).toBe(pts);
    expect(slideWindow(pts, { t: 300, v: 0 }, OBSERVATORY_WINDOW, false)).toHaveLength(2);
    const opening = resolveBaseline(
      { ring, points: [], window: null, t: 0, episodeOpen: false, frozen: null },
      settings,
    );
    const during = resolveBaseline(
      {
        ring: { weeks: weeksOf([0, 0, 0], [0, 0, 0]) },
        points: [],
        window: null,
        t: 900,
        episodeOpen: true,
        frozen: opening,
      },
      settings,
    );
    expect(during).toBe(opening);
  });
  it("keeps the ring to 8 weeks", () => {
    let ring = pushWeek(undefined, level(1, 0), false, settings);
    for (let i = 2; i <= 10; i++) ring = pushWeek(ring, level(i, 0), false, settings);
    expect(ring.weeks.map((w) => w.c)).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
  });
});

describe("summariseSlot", () => {
  it("level hour: median and raw MAD of the Bins", () => {
    const bins = [10, 12, 14, 16].map((value) => ({ value }));
    expect(summariseSlot(bins, 12, settings)).toEqual({
      c: 13,
      h: 2,
      silent: null,
      devicesSum: null,
    });
  });
  it("is absent when too few Bins hold a value", () => {
    const bins = [{ value: 1 }, { value: null }, { value: 2 }];
    expect(summariseSlot(bins, 12, settings)).toBeNull();
  });
  it("device hour keeps sums; the one-Bin slot keeps no devicesSum", () => {
    const bins = [100, 100, 100, 100].map((value) => ({ value, silent: 2 }));
    expect(summariseSlot(bins, 12, settings, 2)).toEqual({
      c: 50,
      h: null,
      silent: 8,
      devicesSum: 400,
    });
    expect(summariseSlot([{ value: 100, silent: 5 }], 1, settings)).toEqual({
      c: 100,
      h: null,
      silent: 5,
      devicesSum: null,
    });
  });
});
