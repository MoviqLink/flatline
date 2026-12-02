/** Piece 4 hand traces (design "Piece 4: Dark share per Family"), literal values. */
import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import { updateFamilyDarkShare } from "./family-dark-share.js";
import type { DarkShareEstimate } from "./family-dark-share.js";
import { darkShareInterval } from "./interval.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

function step(window: readonly number[], k: number | null, n: number, cut = false) {
  const r = updateFamilyDarkShare(window, k, n, cut, settings);
  if (!r.ok) throw new Error(`step failed: ${r.error.code}`);
  return r.value;
}

function run(counts: readonly (readonly [number, number])[]): DarkShareEstimate[] {
  let window: readonly number[] = [];
  const out: DarkShareEstimate[] = [];
  for (const [k, n] of counts) {
    const s = step(window, k, n);
    window = s.window;
    if (s.estimate !== null) out.push(s.estimate);
  }
  return out;
}

describe("Piece 4 family dark share", () => {
  it("uses M = 5 from the settings", () => {
    expect(settings.darkShareWindowBins).toBe(5);
  });

  it("gives Beta(0.5, 3.5), mean 0.125 and sd 0.148 for 0 of 3, at bin 1 and at bin 100", () => {
    const estimates = run(Array.from({ length: 100 }, () => [0, 3] as const));
    for (const i of [0, 99]) {
      const e = estimates[i] as DarkShareEstimate;
      expect(e.alpha).toBe(0.5);
      expect(e.beta).toBe(3.5);
      expect(e.mean).toBe(0.125);
      expect(e.variance).toBeCloseTo(0.021875, 12);
      expect(Math.sqrt(e.variance)).toBeCloseTo(0.148, 3);
    }
  });

  it("has the interval of Beta(0.5, 3.5) from independent literals", () => {
    const e = (run([[0, 3]]) as DarkShareEstimate[])[0] as DarkShareEstimate;
    expect(e.interval.lower).toBeCloseTo(0.000603, 6);
    expect(e.interval.upper).toBeCloseTo(0.4441, 4);
    expect(e.interval.intervalWidened).toBe(false);
    expect(e.interval.fullRangeNoBetaFit).toBe(false);
  });

  it("follows the step table: mean above one half at bin 3 for n = 3 and n = 100", () => {
    const table: Record<number, readonly number[]> = {
      3: [0.275, 0.425, 0.575, 0.725, 0.875],
      100: [0.203, 0.401, 0.599, 0.797, 0.995],
    };
    for (const n of [3, 100]) {
      const zeros = Array.from({ length: 5 }, () => [0, n] as const);
      const ones = Array.from({ length: 5 }, () => [n, n] as const);
      const means = run([...zeros, ...ones])
        .slice(5)
        .map((e) => e.mean);
      (table[n] as readonly number[]).forEach((m, i) => expect(means[i]).toBeCloseTo(m, 3));
      expect(means[2]).toBeGreaterThan(0.5);
      expect(means[1]).toBeLessThan(0.5);
    }
  });

  it("keeps alpha and beta of the step table, n = 3 bin 3: 2.3 and 1.7", () => {
    const zeros = Array.from({ length: 5 }, () => [0, 3] as const);
    const e = run([...zeros, [3, 3], [3, 3], [3, 3]]).at(-1) as DarkShareEstimate;
    expect(e.alpha).toBeCloseTo(2.3, 12);
    expect(e.beta).toBeCloseTo(1.7, 12);
  });

  it("cuts the memory: the estimate restarts from the prior and the current bin", () => {
    let w: readonly number[] = [];
    for (let i = 0; i < 5; i++) w = step(w, 0, 3).window;
    const cut = step(w, 3, 3, true);
    expect(cut.window).toEqual([1]);
    expect((cut.estimate as DarkShareEstimate).mean).toBeCloseTo(3.5 / 4, 12);
    const kept = step(w, 3, 3, false);
    expect((kept.estimate as DarkShareEstimate).mean).toBeCloseTo(1.1 / 4, 12);
  });

  it("pushes nothing for a missing count or no devices, and a cut still empties the window", () => {
    const w = [0.25, 0.5];
    expect(step(w, null, 3)).toEqual({ window: w, estimate: null });
    expect(step(w, 0, 0)).toEqual({ window: w, estimate: null });
    expect(step(w, null, 3, true)).toEqual({ window: [], estimate: null });
  });

  it("returns typed errors for impossible counts", () => {
    expect(updateFamilyDarkShare([], 4, 3, false, settings).ok).toBe(false);
    expect(updateFamilyDarkShare([], 1.5, 3, false, settings).ok).toBe(false);
    expect(updateFamilyDarkShare([], Number.NaN, 3, false, settings).ok).toBe(false);
    expect(updateFamilyDarkShare([], 1, Number.POSITIVE_INFINITY, false, settings).ok).toBe(false);
  });
});

describe("Dark_Share_Interval", () => {
  it("widens Beta(0.01, 1) so the upper end is the mean", () => {
    const mean = 0.01 / 1.01;
    const variance = (0.01 * 1) / (1.01 * 1.01 * 2.01);
    const i = darkShareInterval(mean, variance, settings);
    expect(mean).toBeCloseTo(0.009901, 6);
    expect(0.95 ** 100).toBeCloseTo(0.0059205, 7);
    expect(i.upper).toBe(mean);
    expect(i.intervalWidened).toBe(true);
    expect(i.lower).toBeLessThan(1e-100);
  });

  it("is 0 to 1 and flagged when no Beta fits", () => {
    for (const [m, v] of [
      [0.5, 0.25],
      [0, 0.1],
      [0.3, 0],
    ] as const) {
      expect(darkShareInterval(m, v, settings)).toEqual({
        lower: 0,
        upper: 1,
        intervalWidened: false,
        fullRangeNoBetaFit: true,
      });
    }
  });
});
