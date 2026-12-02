import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import { blockWeights } from "./block-weights.js";
import {
  forwardStep,
  pOutage,
  predictLogOdds,
  restingState,
  sigmoid,
  zoneEvidence,
} from "./hidden-markov.js";
import type { HiddenMarkovState } from "./hidden-markov.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

const evidenceArb = fc.double({ min: -400, max: 400, noNaN: true });
const maybeEvidenceArb = fc.option(evidenceArb, { nil: null });
const devicesArb = fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 5000 }));

describe("hidden Markov properties", () => {
  // Feature: detection-engine, Property 1: Probabilities stay in 0 to 1
  it("Property 1: P(outage) stays within 0 and 1 for any evidence, including missing", () => {
    // **Validates: Requirements 18.6, 18.2**
    fc.assert(
      fc.property(fc.array(maybeEvidenceArb, { minLength: 1, maxLength: 300 }), (evidence) => {
        let state: HiddenMarkovState = restingState(settings);
        for (const e of evidence) {
          state = forwardStep(state, e, settings);
          const p = pOutage(state);
          if (!(p >= 0 && p <= 1)) throw new Error(`out of range: ${String(p)}`);
        }
      }),
    );
  });

  // Feature: detection-engine, Property 22: With no evidence the model settles at its stationary distribution
  it("Property 22: with no evidence the model settles at pIn / (pIn + pOut)", () => {
    // **Validates: Requirements 18.1, 18.10**
    const stationary = settings.transitionIn / (settings.transitionIn + settings.transitionOut);
    fc.assert(
      fc.property(fc.double({ min: -60, max: 60, noNaN: true }), (start) => {
        let state: HiddenMarkovState = { logOdds: start };
        for (let i = 0; i < 6000; i += 1) state = forwardStep(state, 0, settings);
        expect(pOutage(state)).toBeCloseTo(stationary, 9);
      }),
      { numRuns: 25 },
    );
  });

  // Feature: detection-engine, Property 26: One forward step multiplies the odds by exp(E) times the prior transition
  it("Property 26: the odds after a step are the predicted odds times exp(E)", () => {
    // **Validates: Requirements 18.1, 27.26**
    const { transitionIn: pIn, transitionOut: pOut } = settings;
    fc.assert(
      fc.property(
        fc.double({ min: -12, max: 12, noNaN: true }),
        fc.double({ min: -20, max: 20, noNaN: true }),
        (logOdds, e) => {
          const p = sigmoid(logOdds);
          const predicted = p * (1 - pOut) + (1 - p) * pIn;
          const predictedOdds = predicted / (1 - predicted);
          const after = forwardStep({ logOdds }, e, settings);
          const ratio = Math.exp(after.logOdds) / predictedOdds;
          expect(ratio / Math.exp(e)).toBeCloseTo(1, 9);
          // The same in the log domain, which holds for evidence of any size.
          expect(after.logOdds - predictLogOdds(logOdds, settings)).toBeCloseTo(e, 9);
        },
      ),
    );
  });

  // Feature: detection-engine, Property 23: One block gives that block's evidence (model half)
  it("Property 23: one block whose families agree gives that evidence; one family gives its own", () => {
    // **Validates: Requirements 18.3, 18.4, 27.23**
    fc.assert(
      fc.property(
        evidenceArb,
        fc.array(devicesArb, { minLength: 1, maxLength: 8 }),
        (e, devices) => {
          const same = devices.map((d, i) => ({
            family: `f${String(i)}`,
            block: "only",
            devicesExpected: d,
            evidence: e,
          }));
          expect(zoneEvidence(same)).toBeCloseTo(e, 9);
          const [first] = same;
          if (first !== undefined) expect(zoneEvidence([first])).toBeCloseTo(e, 12);
        },
      ),
    );
  });

  // Feature: detection-engine, Property 28: Block weights sum to one (model half)
  it("Property 28: the weights of a block add up to one, and the zone evidence ignores order", () => {
    // **Validates: Requirements 18.4, 18.5, 18.8, 27.28**
    fc.assert(
      fc.property(
        fc.array(fc.tuple(devicesArb, evidenceArb, fc.constantFrom("A", "B", "C")), {
          minLength: 1,
          maxLength: 10,
        }),
        (rows) => {
          const weights = blockWeights(rows.map(([d]) => d));
          const sum = weights.reduce((a, b) => a + b, 0);
          expect(sum).toBeCloseTo(1, 12);
          expect(weights.every((w) => w >= 0)).toBe(true);
          const inputs = rows.map(([d, e, b], i) => ({
            family: `f${String(i)}`,
            block: b,
            devicesExpected: d,
            evidence: e,
          }));
          const forward = zoneEvidence(inputs);
          const backward = zoneEvidence([...inputs].reverse());
          expect(Math.abs(forward - backward)).toBeLessThanOrEqual(1e-9 * (1 + Math.abs(forward)));
        },
      ),
    );
  });
});
