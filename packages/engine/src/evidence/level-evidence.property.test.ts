import fc from "fast-check";
import { describe, it } from "vitest";

import type { Baseline } from "../baseline/baseline.js";
import { loadSettings } from "../settings/settings.js";
import { familyLevelEvidence, type SignalEvidence } from "./level-bin.js";
import {
  initialLevelState,
  levelEvidence,
  levelStep,
  twoSidedEvidence,
  type LevelFilterState,
} from "./level-evidence.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

const unit: Baseline = {
  kind: "hour_of_week",
  weeks: 8,
  median: 0,
  spread: 1,
  noSpread: false,
  widened: false,
  p0: null,
  expected: null,
};

const near = (a: number, b: number, tol = 1e-9): boolean =>
  Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const num = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const valueArb = fc.option(num(-45, 6), { nil: null });
const stateArb = fc.record({ x: num(-15, 5), p: num(0.01, 10) });

/** Runs the filter, optionally frozen on the Bins where `open` is true. */
function trace(values: readonly (number | null)[], open: (i: number) => boolean) {
  let state: LevelFilterState = initialLevelState(settings);
  return values.map((v, i) => {
    const step = levelStep(state, v, unit, settings, open(i));
    state = step.state;
    return step;
  });
}

describe("level evidence properties", () => {
  // Feature: detection-engine, Property 25: a rise in the level never raises evidence
  it("Property 25: a rise never raises the evidence", () => {
    // **Validates: Requirements 14.13, 27.25**
    fc.assert(
      fc.property(stateArb, num(-40, 20), num(0, 30), (state, v, rise) => {
        const low = levelStep(state, v, unit, settings, false);
        const high = levelStep(state, v + rise, unit, settings, false);
        return high.evidence <= low.evidence + 1e-9 * Math.max(1, Math.abs(low.evidence));
      }),
    );
  });

  // Feature: detection-engine, Property 13: missing level values match a shortened series
  it("Property 13: a missing Bin matches the series with that Bin removed and the time kept", () => {
    // **Validates: Requirements 14.5, 27.13**
    fc.assert(
      fc.property(fc.array(valueArb, { minLength: 2, maxLength: 40 }), fc.nat(), (values, seed) => {
        const i = seed % values.length;
        const withNull = values.map((v, k) => (k === i ? null : v));
        const full = trace(withNull, () => false);
        // Shortened series: the point is removed and the filter predicts across the gap.
        let state: LevelFilterState = initialLevelState(settings);
        const kept: number[] = [];
        withNull.forEach((v, k) => {
          if (k === i) {
            state = { x: state.x, p: state.p + settings.levelProcessNoise };
            return;
          }
          const step = levelStep(state, v, unit, settings, false);
          state = step.state;
          kept.push(step.evidence);
        });
        const expected = full.filter((_, k) => k !== i).map((s) => s.evidence);
        return full[i]?.evidence === 0 && expected.every((e, k) => near(e, kept[k] as number));
      }),
    );
  });

  // Feature: detection-engine, Property 30: a frozen level filter does not move
  it("Property 30: the filter does not move while an Episode is open", () => {
    // **Validates: Requirements 14.11, 14.14, 27.30**
    fc.assert(
      fc.property(
        fc.array(valueArb, { minLength: 4, maxLength: 60 }),
        fc.nat(),
        fc.nat(),
        (values, a, b) => {
          const i = 1 + (a % (values.length - 2));
          const j = i + (b % (values.length - 1 - i)) + 1;
          const steps = trace(values, (k) => k >= i && k <= j);
          const before = steps[i - 1]?.state;
          return steps
            .slice(i, j + 1)
            .every((s) => s.state.x === before?.x && s.state.p === before?.p);
        },
      ),
    );
  });

  // Feature: detection-engine, Property 31: frequency evidence is even in z
  it("Property 31: a deviation and its mirror give the same frequency evidence", () => {
    // **Validates: Requirements 42.3, 27.31**
    fc.assert(
      fc.property(num(-80, 80), num(0.5, 50), (z, D) => {
        const e = twoSidedEvidence(z, D);
        return near(e, twoSidedEvidence(-z, D)) && e >= twoSidedEvidence(0, D) - 1e-12;
      }),
    );
  });

  // Feature: detection-engine, Property 32: a signal without the flag changes nothing weighed
  it("Property 32: a signal without the evidence flag leaves the family evidence unchanged", () => {
    // **Validates: Requirements 30.9, 42.1, 27.32**
    const flagged = fc.array(fc.record({ evidence: fc.constant(true), value: valueArb }), {
      maxLength: 3,
    });
    const others = fc.array(
      fc.record({ evidence: fc.constant(false), value: fc.option(num(-1e5, 1e5), { nil: null }) }),
      { maxLength: 5 },
    );
    fc.assert(
      fc.property(flagged, others, others, (fs, o1, o2) => {
        const mean = (xs: readonly SignalEvidence[]) => familyLevelEvidence([...fs, ...xs]);
        return mean(o1) === mean(o2) && mean(o1) === mean([]);
      }),
    );
  });

  // Feature: detection-engine, Property 33: D shapes the evidence and does not cap it
  it("Property 33: the evidence is finite, does not fall as the drop grows and passes D", () => {
    // **Validates: Requirements 14.3, 27.33**
    fc.assert(
      fc.property(num(0.5, 50), num(0, 150), num(0, 50), (D, m, more) => {
        const e1 = levelEvidence(-m, D);
        const e2 = levelEvidence(-(m + more), D);
        const finite = Number.isFinite(e1) && Number.isFinite(e2);
        return (
          finite &&
          e2 >= e1 - 1e-9 * Math.max(1, Math.abs(e1)) &&
          levelEvidence(-2 * D, D) > levelEvidence(-D, D)
        );
      }),
    );
  });

  // Feature: detection-engine, Property 24 (first half): one measurement, no noise
  it("Property 24: with one measurement and no noise the filter returns it", () => {
    // **Validates: Requirements 14.7, 27.24**
    const noNoise = { ...settings, levelProcessNoise: 0, levelMeasurementNoise: 0 };
    // `z` stays at least 0.1 inside the gate so that the gate does not skip the correction.
    const limit = settings.innovationGate - 0.1;
    fc.assert(
      fc.property(stateArb, num(-limit, limit), (state, z) => {
        const y = state.x + z * Math.sqrt(state.p);
        const step = levelStep(state, y, unit, noNoise, false);
        return near(step.state.x, y, 1e-9) && step.gated === false;
      }),
    );
  });
});
