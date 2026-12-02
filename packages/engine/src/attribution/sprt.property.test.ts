import fc from "fast-check";
import { describe, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import {
  INITIAL_ATTRIBUTION,
  attributionKind,
  attributionStep,
  type AttributionState,
  type AttributionWeights,
} from "./sprt.js";
import { binWeight, gridDemandWeight, type BinContribution } from "./weights.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;
const weights: AttributionWeights = {
  routes: { pYesGivenPower: 0.90625, pYesGivenInternet: 0.5, yes: 0.5947, no: -1.674 },
  battery: null,
};

const weightArb = fc.double({ min: -400, max: 400, noNaN: true });
const anyWeightArb = fc.oneof(weightArb, fc.constant(Number.NaN), fc.constant(Infinity));
const ratioArb = fc.option(fc.double({ min: 0, max: 1.2, noNaN: true }), { nil: null });

function run(
  perBin: readonly { w: number; ratio: number | null }[],
  from: AttributionState = INITIAL_ATTRIBUTION,
): AttributionState[] {
  const states: AttributionState[] = [];
  let s = from;
  perBin.forEach((b, i) => {
    s = attributionStep(
      s,
      { bin: 300 * i, binWeight: b.w, routesRatio: b.ratio, batteryChange: false },
      weights,
      settings,
    );
    states.push(s);
  });
  return states;
}

const attributingArb = fc.record({
  family: fc.constantFrom("grid", "grid-frequency", "routing"),
  feedsAttribution: fc.constant(true),
  weight: weightArb,
});
const dependentArb = (name: string) =>
  fc.record({
    family: fc.constant(name),
    feedsAttribution: fc.constant(false),
    weight: anyWeightArb,
  });

describe("attribution properties", () => {
  // Feature: detection-engine, Property 12: Non-attributing silence leaves Attribution unchanged
  it("Property 12: whatever the families with feedsAttribution = false do, the statistic is unchanged", () => {
    // **Validates: Requirements 27.12, 19.5**
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            fed: fc.array(attributingArb, { maxLength: 3 }),
            a: fc.array(dependentArb("ripe-atlas-probes"), { maxLength: 2 }),
            b: fc.array(dependentArb("citizen-sensors"), { maxLength: 2 }),
            ratio: ratioArb,
          }),
          { minLength: 1, maxLength: 30 },
        ),
        (bins) => {
          const silent = (xs: readonly BinContribution[]) => xs.map((c) => ({ ...c, weight: 0 }));
          const quiet = bins.map((b) => ({
            w: binWeight([...b.fed, ...silent(b.a), ...silent(b.b)]),
            ratio: b.ratio,
          }));
          const loud = bins.map((b) => ({
            w: binWeight([...b.fed, ...b.a, ...b.b]),
            ratio: b.ratio,
          }));
          const x = run(quiet);
          const y = run(loud);
          if (JSON.stringify(x) !== JSON.stringify(y)) throw new Error("attribution changed");
        },
      ),
    );
  });

  // Feature: detection-engine, Property 29: Attribution kind is stable after its first threshold crossing
  it("Property 29: after the first crossing the kind, the statistic and the bin never change", () => {
    // **Validates: Requirements 27.29, 19.22**
    fc.assert(
      fc.property(
        fc.array(fc.record({ w: weightArb, ratio: ratioArb }), { minLength: 1, maxLength: 60 }),
        (perBin) => {
          const states = run(perBin);
          const first = states.findIndex((s) => s.decided !== null);
          if (first < 0) return;
          const decided = states[first] as AttributionState;
          for (const s of states.slice(first)) {
            if (attributionKind(s) !== attributionKind(decided)) throw new Error("kind changed");
            if (s.statistic !== decided.statistic) throw new Error("statistic moved");
            if (s.decidedAt !== decided.decidedAt) throw new Error("bin changed");
          }
          const edge = decided.decided === "electrical" ? settings.sprtUpper : settings.sprtLower;
          if (decided.statistic !== edge) throw new Error("not held at the threshold");
        },
      ),
    );
  });

  // Feature: detection-engine, Property 32 (attribution half): a signal without the evidence flag changes nothing weighed
  it("Property 32: the grid weight ignores the values of signals without the evidence flag", () => {
    // **Validates: Requirements 27.32, 42.1**
    const flagged = fc.array(
      fc.record({
        evidence: fc.constant(true),
        value: fc.option(weightArb, { nil: null }),
      }),
      { maxLength: 2 },
    );
    const unflagged = fc.array(
      fc.record({
        evidence: fc.constant(false),
        value: fc.option(fc.double({ noNaN: false }), { nil: null }),
      }),
      { maxLength: 4 },
    );
    fc.assert(
      fc.property(flagged, unflagged, unflagged, (kept, one, other) => {
        const a = gridDemandWeight([...kept, ...one]);
        const b = gridDemandWeight([...kept, ...other]);
        if (!Object.is(a, b)) throw new Error("weight moved");
      }),
    );
  });
});
