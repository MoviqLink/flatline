/** Coverage rule of a level same-day baseline (P3, P4) and the LU grid example. */
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { mad, median } from "../stats/median.js";
import { loadSettings } from "../settings/settings.js";
import {
  MAD_TO_SIGMA,
  pooledSilenceRate,
  type Baseline,
  type BaselineOutcome,
} from "./baseline.js";
import {
  OBSERVATORY_WINDOW,
  sameDayBaseline,
  windowPoints,
  type SameDayWindow,
  type WindowPoint,
} from "./same-day.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;
const T = 1_700_000_000;

/** The function as it was before the coverage rule: the oracle. */
function oldSameDay(
  points: readonly WindowPoint[],
  t: number,
  window: SameDayWindow,
): BaselineOutcome {
  const inside = windowPoints(points, t, window);
  if (inside.length === 0) return { status: "no_baseline" };
  if (inside.length < settings.sameDayMinBins) {
    return { status: "baseline_too_short", bins: inside.length };
  }
  const values = inside.map((p) => p.v as number);
  const spread = MAD_TO_SIGMA * (mad(values) as number);
  const device = inside.every((p) => p.silent !== undefined);
  const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
  const m = median(values) as number;
  const baseline: Baseline = {
    kind: "same_day",
    weeks: 0,
    median: m,
    spread,
    noSpread: spread === 0,
    widened: false,
    p0: device ? pooledSilenceRate(sum(inside.map((p) => p.silent ?? 0)), sum(values)) : null,
    expected: device ? m : null,
  };
  return { status: "ok", baseline };
}

const offsets = fc.uniqueArray(fc.integer({ min: 0, max: 53 }), { minLength: 0, maxLength: 20 });
const levelArb = offsets.map((os) =>
  os.map((o) => ({ t: T - 5 * 3600 + o * 300, v: 700 + (o % 7) })),
);
const deviceArb = offsets.map((os) =>
  os.map((o) => ({ t: T - 5 * 3600 + o * 300, v: 50 + (o % 5), silent: o % 3 })),
);

describe("same-day coverage", () => {
  it("P3: below the coverage, too short with the point count; else the old outcome", () => {
    fc.assert(
      fc.property(levelArb, (pts) => {
        const w = OBSERVATORY_WINDOW;
        const inside = windowPoints(pts, T, w);
        const end = Math.min(T + w.to, T);
        const cov =
          inside.length === 0
            ? 1
            : (end - Math.min(...inside.map((p) => p.t))) / (end - (T + w.from));
        const out = sameDayBaseline(pts, T, w, settings);
        if (inside.length > 0 && cov < settings.sameDayMinCoverage) {
          expect(out).toEqual({ status: "baseline_too_short", bins: inside.length });
        } else {
          expect(out).toEqual(oldSameDay(pts, T, w));
        }
      }),
    );
  });
  it("P4: a device window gives exactly the old outcome", () => {
    fc.assert(
      fc.property(deviceArb, (pts) => {
        expect(sameDayBaseline(pts, T, OBSERVATORY_WINDOW, settings)).toEqual(
          oldSameDay(pts, T, OBSERVATORY_WINDOW),
        );
      }),
    );
  });
  it("LU grid: 4 points of 705-707 MW in 20 minutes are too short; over 2 h 15 they are ok", () => {
    const end = T - 1800;
    const vs = [705, 706, 707, 706];
    const four = vs.map((v, i) => ({ t: end - 1200 + i * 300, v }));
    expect(sameDayBaseline(four, T, OBSERVATORY_WINDOW, settings)).toEqual({
      status: "baseline_too_short",
      bins: 4,
    });
    const wide = vs.map((v, i) => ({ t: end - 8100 + i * 2400, v }));
    expect(sameDayBaseline(wide, T, OBSERVATORY_WINDOW, settings).status).toBe("ok");
  });
});
