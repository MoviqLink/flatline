/**
 * Piece 3c hand examples (design "3c. Level Witnesses"): the evidence table at D = 10, one step of
 * the filter, the two traces of Requirement 14.17, the frequency evidence and the Bin rules.
 */
import { describe, expect, it } from "vitest";

import type { Baseline } from "../baseline/baseline.js";
import { loadSettings } from "../settings/settings.js";
import { binValue, familyLevelEvidence, frequencyBinValue, type LevelSample } from "./level-bin.js";
import {
  initialLevelState,
  levelDeviation,
  levelEvidence,
  levelStep,
  twoSidedEvidence,
  type LevelFilterState,
} from "./level-evidence.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;
const D = settings.levelDropScale;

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

/** Runs the filter on a constant value for `bins` Bins and returns every step. */
function run(value: number, bins: number, episodeOpen: boolean, gate = settings.innovationGate) {
  const s = { ...settings, innovationGate: gate };
  let state: LevelFilterState = initialLevelState(s);
  const steps = [];
  for (let i = 0; i < bins; i++) {
    const step = levelStep(state, value, unit, s, episodeOpen);
    steps.push(step);
    state = step.state;
  }
  return steps;
}

describe("level evidence at D = 10", () => {
  it("settings are the ones the hand examples assume", () => {
    expect(D).toBe(10);
    expect(settings.innovationGate).toBe(4);
    expect(settings.levelProcessNoise).toBe(0.5);
  });

  it("matches the table of the design", () => {
    expect(levelEvidence(0, D)).toBeCloseTo(-2.077, 3);
    expect(levelEvidence(-4, D)).toBeCloseTo(6.616, 3);
    expect(levelEvidence(4, D)).toBeCloseTo(-3.744, 3);
    expect(levelEvidence(-1.5, D)).toBeCloseTo(-0.328, 3);
  });

  it("does not cap the evidence beyond D", () => {
    expect(levelEvidence(-12, D)).toBeCloseTo(66.833, 3);
    expect(levelEvidence(-41.1, D)).toBeCloseTo(355.5, 0);
  });
});

describe("one filter step", () => {
  it("steady start x = 0, P = 0.20711, y = -1.5", () => {
    const start = initialLevelState(settings);
    expect(start.p).toBeCloseTo(0.20711, 5);
    const step = levelStep(start, -1.5, unit, settings, false);
    expect(step.z).toBeCloseTo(-1.5, 5);
    expect(step.state.x).toBeCloseTo(-1.06066, 5);
    expect(step.state.p).toBeCloseTo(0.20711, 5);
    expect(step.evidence).toBeCloseTo(-0.328, 3);
    expect(step.gated).toBe(false);
  });

  it("a missing value predicts only and adds nothing", () => {
    const start = initialLevelState(settings);
    const step = levelStep(start, null, unit, settings, false);
    expect(step.status).toBe("missing");
    expect(step.evidence).toBe(0);
    expect(step.state.x).toBe(start.x);
    expect(step.state.p).toBeCloseTo(start.p + 0.5, 12);
  });

  it("a zero spread or no baseline gives no evidence", () => {
    const start = initialLevelState(settings);
    const flat = levelStep(start, -5, { ...unit, spread: 0, noSpread: true }, settings, false);
    expect(flat.status).toBe("no_spread");
    expect(flat.evidence).toBe(0);
    expect(levelStep(start, -5, null, settings, false).status).toBe("no_baseline");
    expect(levelDeviation(0, unit).y).toBe(0);
  });
});

describe("trace (a): ten-Bin drop with an Episode open", () => {
  const steps = run(-12, 10, true);

  it("every Bin has z = -12 and evidence 66.833, and nothing moves", () => {
    for (const s of steps) {
      expect(s.z).toBeCloseTo(-12, 3);
      expect(s.evidence).toBeCloseTo(66.833, 3);
      expect(s.state).toEqual(initialLevelState(settings));
    }
    expect(steps.reduce((a, s) => a + s.evidence, 0)).toBeCloseTo(668.33, 1);
  });

  it("the Bin after the Episode closes starts from the frozen state", () => {
    const after = levelStep(steps[9]!.state, -12, unit, settings, false);
    expect(after.z).toBeCloseTo(-12, 3);
  });
});

describe("trace (b): the same shift with no Episode open", () => {
  const steps = run(-12, 24, false);

  it("Bins 1 to 16 are gated, with evidence from 66.833 down to 7.087", () => {
    expect(steps[0]!.evidence).toBeCloseTo(66.833, 3);
    expect(steps[1]!.evidence).toBeCloseTo(46.072, 3);
    expect(steps[15]!.evidence).toBeCloseTo(7.087, 3);
    expect(steps.slice(0, 16).every((s) => s.gated && s.state.x === 0)).toBe(true);
    expect(steps[15]!.state.p).toBeCloseTo(0.20711 + 0.5 * 16, 4);
  });

  it("re-locks at Bin 17 and learns the shift as normal from Bin 18", () => {
    expect(steps[16]!.gated).toBe(false);
    expect(steps[16]!.evidence).toBeCloseTo(6.616, 3);
    expect(steps[16]!.state.x).toBeCloseTo(-11.6095, 4);
    expect(steps[16]!.state.p).toBeCloseTo(0.28336, 5);
    expect(steps[17]!.evidence).toBeCloseTo(-1.749, 3);
    expect(steps[17]!.state.x).toBeCloseTo(-11.8937, 4);
    expect(steps[23]!.evidence).toBeCloseTo(-2.077, 3);
  });

  it("sums to 331.37 over Bins 1 to 17 and 317.28 over 1 to 24", () => {
    const sum = (n: number): number => steps.slice(0, n).reduce((a, s) => a + s.evidence, 0);
    expect(sum(17)).toBeCloseTo(331.37, 1);
    expect(sum(24)).toBeCloseTo(317.28, 1);
  });

  it("an ungated filter absorbs 70.7 % of the shift in the first Bin", () => {
    const ungated = run(-12, 10, false, Infinity);
    expect(ungated[0]!.state.x / -12).toBeCloseTo(0.7071, 4);
    expect(ungated[0]!.gated).toBe(false);
    const total = ungated.slice(0, 10).reduce((a, s) => a + s.evidence, 0);
    expect(total).toBeCloseTo(56.43, 1);
  });
});

describe("frequency evidence", () => {
  it("E2(0) = -2.077 and E2(+-4) = 5.923 at D = 10", () => {
    expect(twoSidedEvidence(0, D)).toBeCloseTo(-2.077, 3);
    expect(twoSidedEvidence(4, D)).toBeCloseTo(5.923, 3);
    expect(twoSidedEvidence(-4, D)).toBeCloseTo(5.923, 3);
    expect(twoSidedEvidence(-12, D)).toBeCloseTo(66.14, 2);
  });

  it("a rise gives the same evidence as a drop of the same size", () => {
    const start = initialLevelState(settings);
    const a = levelStep(start, -3, unit, settings, false, true);
    const b = levelStep(start, 3, unit, settings, false, true);
    expect(a.evidence).toBeCloseTo(b.evidence, 10);
  });

  it("each Zone keeps its own state: an open Episode freezes only that Zone", () => {
    const start = initialLevelState(settings);
    const open = levelStep(start, -2, unit, settings, true, true);
    const quiet = levelStep(start, -2, unit, settings, false, true);
    expect(open.state).toEqual(start);
    expect(quiet.state).not.toEqual(start);
  });
});

const sample = (t: number, v: number | null): LevelSample => ({ t, v });

describe("one value per Bin", () => {
  const minute = (vals: (number | null)[]): LevelSample[] => vals.map((v, i) => sample(i * 60, v));

  it("a one-minute series gives the mean of the Bin", () => {
    const full = minute([26950, 26980, 27010, 26990, 27020]);
    expect(binValue(full, 0, settings)).toBe(26990);
    const four = minute([26950, null, 27010, 26990, 27020]);
    expect(binValue(four, 0, settings)).toBe(26992.5);
    const three = minute([26950, null, 27010, null, 27020]);
    expect(binValue(three, 0, settings)).toBeNull();
  });

  it("an hourly value belongs to the Bin of its timestamp only", () => {
    const hourly = [sample(32400, 5813.5), sample(36000, 3299.5), sample(39600, 92.4)];
    expect(binValue(hourly, 32400, settings)).toBe(5813.5);
    expect(binValue(hourly, 32700, settings)).toBeNull();
    expect(binValue(hourly, 36000, settings)).toBe(3299.5);
    expect(binValue(hourly, 36000 - 300, settings)).toBeNull();
  });

  it("a 15-minute value lands in one of three Bins", () => {
    const q = [sample(0, 100), sample(900, 110), sample(1800, 120)];
    const bins = [0, 300, 600, 900].map((b) => binValue(q, b, settings));
    expect(bins).toEqual([100, null, null, 110]);
  });

  it("frequency: the largest signed excursion from the median of the previous Bin", () => {
    const prev = [0, 1, 2, 3, 4].map((i) => sample(-300 + i * 60, 49.99));
    const cur = [49.99, 49.97, 49.82, 49.85, 49.99].map((v, i) => sample(i * 60, v));
    const d = frequencyBinValue([...prev, ...cur], 0, settings, 5);
    expect(d).toBeCloseTo(-0.17, 10);
    expect((d! - 0) / 0.0425).toBeCloseTo(-4, 5);
  });

  it("frequency: a thin Bin or a thin previous Bin is missing", () => {
    const prev = [sample(-300, 49.99)];
    const cur = [0, 1, 2, 3, 4].map((i) => sample(i * 60, 49.9));
    expect(frequencyBinValue([...prev, ...cur], 0, settings, 5)).toBeNull();
  });
});

describe("family evidence of the grid", () => {
  it("is the mean of the flagged signals that have a value", () => {
    expect(
      familyLevelEvidence([
        { evidence: true, value: 6 },
        { evidence: true, value: 2 },
        { evidence: false, value: 500 },
      ]),
    ).toBe(4);
  });

  it("leaves out a flagged signal that has no value and gives 0 with none", () => {
    expect(
      familyLevelEvidence([
        { evidence: true, value: null },
        { evidence: true, value: 5 },
      ]),
    ).toBe(5);
    expect(familyLevelEvidence([{ evidence: false, value: 9 }])).toBe(0);
  });
});
