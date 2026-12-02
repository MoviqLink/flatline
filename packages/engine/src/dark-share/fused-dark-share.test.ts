import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import { darkShareEstimate } from "./family-dark-share.js";
import { combineBlock, fuseDarkShare, inverseVarianceWeights } from "./fused-dark-share.js";
import type { FusionFamily } from "./fused-dark-share.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

// The design's worked estimates: A = Beta(0.5, 3.5), B = Beta(60.5, 40.5).
const A = { mean: 0.125, variance: 0.021875 };
const B = { mean: 0.59901, variance: 0.0023549 };

function fam(
  family: string,
  block: string,
  m: { mean: number; variance: number },
  detecting = true,
): FusionFamily {
  return { family, block, detecting, ...m };
}

function fuse(input: readonly FusionFamily[]) {
  const r = fuseDarkShare(input, settings);
  if (!r.ok || r.value === null) throw new Error("no fused estimate");
  return r.value;
}

describe("fused dark share", () => {
  it("matches the Beta estimates of the design", () => {
    const a = darkShareEstimate(0, 3, settings);
    const b = darkShareEstimate(60 / 100, 100, settings);
    expect(a.variance).toBeCloseTo(0.021875, 9);
    expect(b.variance).toBeCloseTo(0.0023549, 7);
  });

  it("two families in one block: inverse-variance weights, variance (Σ w σ)²", () => {
    // w_A = 45.714 / 470.36 = 0.09719, w_B = 0.90281 (1/0.021875 = 45.714, 1/0.0023549 = 424.65)
    const [wA, wB] = inverseVarianceWeights([A.variance, B.variance]);
    expect(wA).toBeCloseTo(0.09719, 4);
    expect(wB).toBeCloseTo(0.90281, 4);
    // mean = 0.09719 × 0.125 + 0.90281 × 0.59901 = 0.55292
    // Σ wσ = 0.09719 × 0.147902 + 0.90281 × 0.048528 = 0.058186, squared 0.003386
    const block = combineBlock([A, B]);
    expect(block.mean).toBeCloseTo(0.55292, 4);
    expect(block.variance).toBeCloseTo(0.003386, 6);
    // Pooled variance would be 0.002126, below the best family's 0.0023549.
    expect(1 / (1 / A.variance + 1 / B.variance)).toBeCloseTo(0.002126, 6);
    expect(block.variance).toBeGreaterThan(B.variance);
  });

  it("two blocks: information adds", () => {
    // Different blocks: info 45.714 + 424.65 = 470.36, mean 0.55294, variance 0.002126
    const f = fuse([fam("a", "atlas", A), fam("b", "ioda", B)]);
    expect(f.blocks).toBe(2);
    expect(f.mean).toBeCloseTo(0.55294, 4);
    expect(f.variance).toBeCloseTo(0.002126, 6);
  });

  it("two blocks with a two-family block", () => {
    // Block 1 = {A, B}: mean 0.55292, variance 0.0033856, info 295.37.
    // Block 2 = C: mean 0.2, variance 0.01, info 100.
    // mean = (0.55292 × 295.37 + 0.2 × 100) / 395.37 = 0.46364; variance = 1 / 395.37 = 0.002529
    const C = { mean: 0.2, variance: 0.01 };
    const f = fuse([fam("a", "ioda", A), fam("b", "ioda", B), fam("c", "atlas", C)]);
    expect(f.mean).toBeCloseTo(0.46364, 3);
    expect(f.variance).toBeCloseTo(0.002529, 5);
  });

  it("one family returns its own mean and variance", () => {
    const f = fuse([fam("a", "atlas", A)]);
    expect(f.mean).toBe(A.mean);
    expect(f.variance).toBe(A.variance);
    expect(f.interval.lower).toBeLessThanOrEqual(A.mean);
    expect(f.interval.upper).toBeGreaterThanOrEqual(A.mean);
  });

  it("leaves out families that do not detect, and gives null with none", () => {
    const f = fuse([fam("a", "atlas", A), fam("g", "freq", B, false)]);
    expect(f.mean).toBe(A.mean);
    expect(f.familyMeans.map((m) => m.family)).toEqual(["a"]);
    const none = fuseDarkShare([fam("g", "freq", B, false)], settings);
    expect(none).toEqual({ ok: true, value: null });
  });

  it("lists both means when families differ by more than the threshold", () => {
    const apart = fuse([fam("a", "atlas", A), fam("b", "ioda", B)]);
    expect(apart.disagreements).toEqual([{ families: ["a", "b"], a: A.mean, b: B.mean }]);
    const close = fuse([fam("a", "atlas", A), fam("b", "ioda", { ...B, mean: 0.3 })]);
    expect(close.disagreements).toEqual([]);
  });

  it("flags the full range when no Beta fits", () => {
    const f = fuse([fam("a", "atlas", { mean: 0.5, variance: 0.3 })]);
    expect(f.interval).toMatchObject({ lower: 0, upper: 1, fullRangeNoBetaFit: true });
  });

  it("returns typed errors for bad input", () => {
    const bad = fuseDarkShare([fam("a", "x", { mean: 0.5, variance: 0 })], settings);
    expect(bad.ok).toBe(false);
    const nan = fuseDarkShare([fam("a", "x", { mean: Number.NaN, variance: 0.1 })], settings);
    expect(nan.ok).toBe(false);
    const rule = fuseDarkShare([fam("a", "x", A)], { ...settings, fusionVarianceRule: "other" });
    expect(rule.ok).toBe(false);
  });
});
