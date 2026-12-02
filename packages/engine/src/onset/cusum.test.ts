import { describe, expect, it } from "vitest";

import { blockWeights } from "../p-outage/block-weights.js";
import { uncalibratedSettings } from "../settings/uncalibrated.testkit.js";
import {
  INITIAL_CUSUM,
  blockStatistic,
  crossesThreshold,
  cusumStep,
  familyCusumStep,
  onsetCap,
  onsetStatistic,
  onsetThreshold,
} from "./cusum.js";
import type { FamilyCusum } from "./cusum.js";

const settings = uncalibratedSettings();
const thr = onsetThreshold(settings);
const cap = onsetCap(settings);

describe("onset threshold and cap", () => {
  it("uses ln 120,000 times the calibration factor, and caps at twice that", () => {
    expect(settings.onsetCalibrationFactor).toBe(1);
    expect(thr).toBeCloseTo(11.695, 3);
    expect(cap).toBeCloseTo(23.39, 2);
    expect(onsetThreshold({ onsetThreshold: 20 })).toBe(20);
    expect(onsetCap({ onsetThreshold: 20 })).toBe(40);
  });
});

describe("one family, the hand example of the design", () => {
  // Evidence -1.386, -1.386, 5.627 x4. Expected cusum after each bin, computed by hand:
  // 0, 0, 5.627, 11.254, 16.881, 22.508; last zero bin 1, 2, 2, 2, 2, 2.
  const evidence = [-1.386, -1.386, 5.627, 5.627, 5.627, 5.627];
  const cusum = [0, 0, 5.627, 11.254, 16.881, 22.508];
  const lastZero = [1, 2, 2, 2, 2, 2];

  it("matches the table bin by bin", () => {
    let state: FamilyCusum = INITIAL_CUSUM;
    evidence.forEach((e, i) => {
      state = familyCusumStep(state, e, i + 1, cap);
      expect(state.cusum).toBeCloseTo(cusum[i] ?? Number.NaN, 9);
      expect(state.lastZeroBin).toBe(lastZero[i]);
    });
  });

  it("crosses the threshold at bin 5, not at bin 4, with onset at bin 2", () => {
    let state: FamilyCusum = INITIAL_CUSUM;
    const crossed: boolean[] = [];
    let onset: number | null = null;
    evidence.forEach((e, i) => {
      state = familyCusumStep(state, e, i + 1, cap);
      const stat = onsetStatistic([{ family: "f", block: "b", state, devicesExpected: 10 }]);
      crossed.push(crossesThreshold(stat.zone, thr));
      if (crossed[i] === true && onset === null) onset = stat.onsetBin;
    });
    expect(crossed).toEqual([false, false, false, false, true, true]);
    expect(onset).toBe(2);
  });

  it("clips a constant evidence of 5.627 at the cap from the fifth bin", () => {
    let s = 0;
    const path: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      s = cusumStep(s, 5.627, cap);
      path.push(s);
    }
    expect(path.slice(0, 4).map((x) => Math.round(x * 1000) / 1000)).toEqual([
      5.627, 11.254, 16.881, 22.508,
    ]);
    expect(path[4]).toBe(cap);
    expect(path[5]).toBe(cap);
  });
});

describe("missing evidence and the cap", () => {
  it("adds nothing for null, undefined and NaN, so the sum does not rise", () => {
    expect(cusumStep(3, null, cap)).toBe(3);
    expect(cusumStep(3, undefined, cap)).toBe(3);
    expect(cusumStep(3, Number.NaN, cap)).toBe(3);
    expect(cusumStep(0, null, cap)).toBe(0);
  });

  it("comes back down from the cap when the evidence turns negative", () => {
    expect(cusumStep(cap, -5, cap)).toBeCloseTo(cap - 5, 12);
  });
});

describe("blocks", () => {
  it("gives the whole weight to families with devices expected, in proportion", () => {
    expect(blockWeights([100, 300, 0])).toEqual([0.25, 0.75, 0]);
  });

  it("shares equally when no family has devices expected", () => {
    expect(blockWeights([0, 0])).toEqual([0.5, 0.5]);
    expect(blockWeights([])).toEqual([]);
  });

  it("computes the weighted mean of a block and the sum over blocks, by hand", () => {
    // Block A: cusum 6 (100 devices) and 2 (300 devices): 0.25 x 6 + 0.75 x 2 = 3.
    // A level family of block A has no devices and gets zero weight.
    // Block B: one family at 4. Zone statistic 3 + 4 = 7.
    const at = (cusum: number, lastZeroBin: number | null): FamilyCusum => ({
      cusum,
      lastZeroBin,
    });
    const result = onsetStatistic([
      { family: "a1", block: "A", state: at(6, 10), devicesExpected: 100 },
      { family: "a2", block: "A", state: at(2, 14), devicesExpected: 300 },
      { family: "a3", block: "A", state: at(20, 99), devicesExpected: 0 },
      { family: "b1", block: "B", state: at(4, 12), devicesExpected: 0 },
    ]);
    expect(blockStatistic([6, 2], [0.25, 0.75])).toBe(3);
    expect(result.blocks).toEqual({ A: 3, B: 4 });
    expect(result.zone).toBe(7);
    // a3 has no weight and does not set the onset; the earliest of 10, 14 and 12 is 10.
    expect(result.onsetBin).toBe(10);
  });

  it("ignores a family at zero when it sets the onset", () => {
    const result = onsetStatistic([
      { family: "a", block: "A", state: { cusum: 5, lastZeroBin: 3 }, devicesExpected: 5 },
      { family: "b", block: "A", state: { cusum: 0, lastZeroBin: 9 }, devicesExpected: 5 },
    ]);
    expect(result.onsetBin).toBe(3);
  });

  it("has no onset when nothing contributes", () => {
    expect(onsetStatistic([]).onsetBin).toBeNull();
    expect(onsetStatistic([]).zone).toBe(0);
  });
});
