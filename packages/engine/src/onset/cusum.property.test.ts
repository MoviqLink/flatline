import fc from "fast-check";
import { describe, it } from "vitest";

import { blockWeights } from "../p-outage/block-weights.js";
import { loadSettings } from "../settings/settings.js";
import { INITIAL_CUSUM, cusumStep, familyCusumStep, onsetCap, onsetStatistic } from "./cusum.js";
import type { FamilyCusum } from "./cusum.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const cap = onsetCap(loaded.value);

const evidenceArb = fc.double({ min: -30, max: 30, noNaN: true });
const devicesArb = fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 5000 }));

describe("onset properties", () => {
  // Feature: detection-engine, Property 19: One-Family Onset_Statistic equals that Family's CUSUM
  it("Property 19: with one family the zone statistic equals that family's CUSUM at every bin", () => {
    // **Validates: Requirements 17.1, 17.2, 27.19**
    fc.assert(
      fc.property(
        fc.array(fc.option(evidenceArb, { nil: null }), { minLength: 1, maxLength: 200 }),
        devicesArb,
        (evidence, devices) => {
          let state: FamilyCusum = INITIAL_CUSUM;
          let own = 0;
          evidence.forEach((e, i) => {
            state = familyCusumStep(state, e, i, cap);
            own = cusumStep(own, e, cap);
            const stat = onsetStatistic([
              { family: "f", block: "b", state, devicesExpected: devices },
            ]);
            if (stat.zone !== own || stat.blocks["b"] !== own) throw new Error("not equal");
          });
        },
      ),
    );
  });

  // Feature: detection-engine, Property 20: Constant evidence grows the CUSUM linearly until the cap
  it("Property 20: constant evidence e grows the CUSUM by exactly e per bin until the cap", () => {
    // **Validates: Requirements 17.9, 17.10, 27.20**
    fc.assert(
      fc.property(
        fc.double({ min: 0.001, max: 40, noNaN: true }),
        fc.integer({ min: 1, max: 400 }),
        (e, bins) => {
          let s = 0;
          for (let i = 0; i < bins; i += 1) {
            const next = cusumStep(s, e, cap);
            if (s + e <= cap ? next !== s + e : next !== cap) throw new Error("not linear");
            if (next < s) throw new Error("fell");
            s = next;
          }
        },
      ),
    );
  });

  // Feature: detection-engine, Property 28: Block and fusion weights sum to one (onset half)
  it("Property 28: block weights are non-negative and sum to one", () => {
    // **Validates: Requirements 18.4, 18.5, 27.28**
    fc.assert(
      fc.property(fc.array(devicesArb, { minLength: 1, maxLength: 12 }), (devices) => {
        const w = blockWeights(devices);
        const sum = w.reduce((a, b) => a + b, 0);
        if (w.length !== devices.length) throw new Error("length");
        if (Math.abs(sum - 1) > 1e-12) throw new Error(`sum ${String(sum)}`);
        const anyDevices = devices.some((d) => d > 0);
        devices.forEach((d, i) => {
          const wi = w[i] ?? Number.NaN;
          if (!(wi >= 0)) throw new Error("negative");
          if (anyDevices && d === 0 && wi !== 0) throw new Error("weight without devices");
        });
      }),
    );
  });

  // Feature: detection-engine, Property 23: One-Block zone statistic equals that Block's (onset half)
  it("Property 23: with one block the zone statistic is that block's statistic", () => {
    // **Validates: Requirements 17.2, 18.3, 27.23**
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.double({ min: 0, max: cap, noNaN: true }), devicesArb), {
          minLength: 1,
          maxLength: 8,
        }),
        (rows) => {
          const stat = onsetStatistic(
            rows.map(([cusum, devicesExpected], i) => ({
              family: `f${String(i)}`,
              block: "only",
              state: { cusum, lastZeroBin: i },
              devicesExpected,
            })),
          );
          if (stat.zone !== stat.blocks["only"]) throw new Error("zone differs from block");
        },
      ),
    );
  });
});
