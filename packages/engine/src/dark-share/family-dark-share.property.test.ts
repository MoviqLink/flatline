import fc from "fast-check";
import { describe, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import { updateFamilyDarkShare } from "./family-dark-share.js";
import type { DarkShareEstimate } from "./family-dark-share.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;
const M = settings.darkShareWindowBins;

type Obs = readonly [k: number, n: number];

/** Runs the counts and returns the estimate of every bin. A cut flag per bin is optional. */
function run(counts: readonly Obs[], cuts: readonly boolean[] = []): DarkShareEstimate[] {
  let window: readonly number[] = [];
  const out: DarkShareEstimate[] = [];
  counts.forEach(([k, n], i) => {
    const r = updateFamilyDarkShare(window, k, n, cuts[i] ?? false, settings);
    if (!r.ok) throw new Error(r.error.code);
    window = r.value.window;
    if (r.value.estimate !== null) out.push(r.value.estimate);
  });
  return out;
}

const obsArb = fc
  .integer({ min: 1, max: 400 })
  .chain((n) => fc.tuple(fc.integer({ min: 0, max: n }), fc.constant(n)));

describe("family dark share properties", () => {
  // Feature: detection-engine, Property 1: probability and share bounds
  it("Property 1: mean, variance and interval stay in range and contain the estimate", () => {
    // **Validates: Requirements 27.1, 15.3, 15.8**
    fc.assert(
      fc.property(
        fc.array(obsArb, { minLength: 1, maxLength: 60 }),
        fc.array(fc.boolean(), { maxLength: 60 }),
        (counts, cuts) =>
          run(counts, cuts).every(
            (e) =>
              e.mean > 0 &&
              e.mean < 1 &&
              e.variance > 0 &&
              e.variance < 0.25 &&
              e.interval.lower >= 0 &&
              e.interval.upper <= 1 &&
              e.interval.lower <= e.mean &&
              e.mean <= e.interval.upper,
          ),
      ),
    );
  });

  // Feature: detection-engine, Property 10: three devices are never certain
  it("Property 10: with three devices the mean is strictly inside (0, 1)", () => {
    // **Validates: Requirements 27.10, 15.5**
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 1, maxLength: 100 }),
        (ks) => run(ks.map((k) => [k, 3] as const)).every((e) => e.mean > 0 && e.mean < 1),
      ),
    );
  });

  // Feature: detection-engine, Property 21: the mean moves towards k / n and never passes it
  it("Property 21: a repeated k of n moves the mean monotonically to its limit", () => {
    // **Validates: Requirements 27.21, 15.1, 15.2, 15.4**
    // The history sits on one side of k / n (all shares at or below it, or all at or above).
    // A window with shares on both sides can move away first, so the identity is stated for
    // one-sided windows. The limit of the mean is (0.5 + k) / (n + 1), between 0.5 and k / n.
    fc.assert(
      fc.property(
        obsArb,
        fc.boolean(),
        fc.array(fc.nat(), { minLength: 1, maxLength: M }),
        fc.integer({ min: 1, max: M + 2 }),
        ([k, n], below, seeds, repeats) => {
          const history = seeds.map((s): Obs => {
            const offset = s % ((below ? k : n - k) + 1);
            return [below ? k - offset : k + offset, n];
          });
          const means = run([...history, ...Array.from({ length: repeats }, () => [k, n] as Obs)])
            .map((e) => e.mean)
            .slice(history.length - 1);
          const limit = (0.5 + k) / (n + 1);
          const eps = 1e-12;
          if (limit < Math.min(0.5, k / n) - eps || limit > Math.max(0.5, k / n) + eps)
            return false;
          const start = means[0] as number;
          for (let i = 1; i < means.length; i++) {
            const prev = means[i - 1] as number;
            const cur = means[i] as number;
            if (below ? cur < prev - eps : cur > prev + eps) return false;
            if (start <= limit ? cur > limit + eps : cur < limit - eps) return false;
          }
          return true;
        },
      ),
    );
  });

  // Feature: detection-engine, Property 27: parameter cap and unforgotten prior
  it("Property 27: alpha + beta never exceeds n + 1, and the prior stays in the mean", () => {
    // **Validates: Requirements 27.27, 15.2, 15.4**
    fc.assert(
      fc.property(fc.array(obsArb, { minLength: 1, maxLength: 150 }), (counts) => {
        const estimates = run(counts);
        return estimates.every((e, i) => {
          const n = (counts[i] as Obs)[1];
          return e.alpha + e.beta <= n + 1 + 1e-9 && e.alpha > 0 && e.beta > 0;
        });
      }),
    );
    // 100 bins of the same k of n never reduce the mean to k / n.
    fc.assert(
      fc.property(obsArb, ([k, n]) => {
        const last = run(Array.from({ length: 100 }, () => [k, n] as Obs)).at(-1);
        const mean = (last as DarkShareEstimate).mean;
        return Math.abs(mean - (0.5 + k) / (n + 1)) < 1e-12 && (2 * k === n || mean !== k / n);
      }),
    );
  });
});
