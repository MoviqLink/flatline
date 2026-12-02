import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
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

describe("transition probabilities and the resting state", () => {
  it("reads 1 / 105,192 into outage and 1 / 72 out of it", () => {
    expect(settings.transitionIn).toBeCloseTo(1 / 105_192, 15);
    expect(settings.transitionOut).toBeCloseTo(1 / 72, 15);
  });

  it("rests at 72 / 105,264 = 0.00068399", () => {
    const rest = pOutage(restingState(settings));
    expect(rest).toBeCloseTo(72 / 105_264, 12);
    expect(rest).toBeCloseTo(0.00068399, 8);
  });

  it("is a fixed point of the prediction step", () => {
    const rest = restingState(settings);
    expect(predictLogOdds(rest.logOdds, settings)).toBeCloseTo(rest.logOdds, 12);
  });
});

describe("one forward step, by hand", () => {
  // From p = 1/2, pOut = 1/72, pIn = 1/105,192, with E = ln 3 (a likelihood ratio of 3):
  // predicted p = 0.5 x 71/72 + 0.5 x 1/105,192 = 0.49306031.
  // predicted odds = 0.49306031 / 0.50693969 = 0.97262124. Posterior odds = 3 x 0.97262124
  // = 2.91786371. Posterior p = 2.91786371 / 3.91786371 = 0.74475886.
  it("predicts 0.49306031 and then multiplies the odds by exp(E)", () => {
    const start: HiddenMarkovState = { logOdds: 0 };
    expect(sigmoid(predictLogOdds(0, settings))).toBeCloseTo(0.49306031, 8);
    expect(pOutage(forwardStep(start, Math.log(3), settings))).toBeCloseTo(0.74475886, 8);
  });
});

describe("the four-bin trace of the design, evidence 0, 0, 5.627, 5.627", () => {
  // Recomputed from the formulas: bins 1 and 2 leave the resting point where it is.
  // Bin 3: predicted odds 0.00068446 x exp(5.627) gives p = 0.15978.
  // Bin 4: predicted p = 0.15757, odds 0.18704, posterior p = 0.98112.
  // The design table says 0.15995 and 0.98116; those use exp(5.627) = 278.07, a slip of 4e-5.
  it("goes from rest to 0.98112 (0.98116 in the design to three decimals)", () => {
    let state = restingState(settings);
    const path: number[] = [];
    for (const e of [0, 0, 5.627, 5.627]) {
      state = forwardStep(state, e, settings);
      path.push(pOutage(state));
    }
    expect(path[0]).toBeCloseTo(0.00068399, 8);
    expect(path[1]).toBeCloseTo(0.00068399, 8);
    expect(path[2]).toBeCloseTo(0.15978, 5);
    expect(path[3]).toBeCloseTo(0.98112, 5);
    expect(path[3]).toBeCloseTo(0.98116, 3);
  });
});

describe("large evidence", () => {
  it("takes evidence of 355 without overflow and stays within 0 and 1", () => {
    let state = restingState(settings);
    for (let i = 0; i < 5; i += 1) {
      state = forwardStep(state, 355.51, settings);
      expect(Number.isFinite(state.logOdds)).toBe(true);
      expect(pOutage(state)).toBe(1);
    }
    // Back to normal with strongly negative evidence.
    state = forwardStep(state, -800, settings);
    expect(pOutage(state)).toBe(0);
    // And it recovers its footing from a probability of exactly zero.
    expect(Number.isFinite(forwardStep(state, 0, settings).logOdds)).toBe(true);
  });

  it("adds nothing for missing evidence", () => {
    const rest = restingState(settings);
    for (const missing of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(forwardStep(rest, missing, settings).logOdds).toBeCloseTo(rest.logOdds, 12);
    }
  });
});

describe("zone evidence", () => {
  it("averages inside a block by devices expected and adds over blocks, by hand", () => {
    // Block A: 0.25 x 8 + 0.75 x 4 = 5; the grid family with no devices has weight zero.
    // Block B: one family, 3. Zone evidence 5 + 3 = 8.
    const e = zoneEvidence([
      { family: "a1", block: "A", devicesExpected: 100, evidence: 8 },
      { family: "a2", block: "A", devicesExpected: 300, evidence: 4 },
      { family: "a3", block: "A", devicesExpected: 0, evidence: 99 },
      { family: "b1", block: "B", devicesExpected: 0, evidence: 3 },
    ]);
    expect(e).toBeCloseTo(8, 12);
  });

  it("gives a missing family no evidence and no weight shift, and an empty zone none", () => {
    expect(zoneEvidence([])).toBe(0);
    const e = zoneEvidence([
      { family: "a", block: "A", devicesExpected: 10, evidence: null },
      { family: "b", block: "A", devicesExpected: 10, evidence: 6 },
    ]);
    expect(e).toBeCloseTo(3, 12);
  });
});
