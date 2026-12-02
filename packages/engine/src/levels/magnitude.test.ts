import { describe, expect, it } from "vitest";

import { magnitude } from "./magnitude.js";

const base = {
  population: 1_000_000,
  share: 0.15,
  interval: { lower: 0.11, upper: 0.19 },
  durationHours: 4,
};

function estimate(input: Parameters<typeof magnitude>[0]) {
  const r = magnitude(input);
  if (!r.ok || r.value.status !== "estimate") throw new Error("no estimate");
  return r.value;
}

describe("magnitude", () => {
  it("is log10 of person-hours, by hand: 1e6 x 0.15 x 4 h = 600,000 -> 5.77815", () => {
    const m = estimate(base);
    expect(m.estimate).toBeCloseTo(5.778151, 5);
    // 1e6 x 0.11 x 4 = 440,000 -> 5.643453 ; 1e6 x 0.19 x 4 = 760,000 -> 5.880814
    expect(m.lower).toBeCloseTo(5.643453, 5);
    expect(m.upper).toBeCloseTo(5.880814, 5);
  });

  it("is uncalibrated without an official figure and calibrated with one, carrying its id", () => {
    expect(estimate(base).calibration).toBe("uncalibrated");
    expect(estimate(base).officialSourceId).toBeNull();
    const cal = estimate({ ...base, official: { sourceId: "ree" } });
    expect(cal.calibration).toBe("calibrated");
    expect(cal.officialSourceId).toBe("ree");
  });

  it("has no lower bound when the dark-share lower bound is zero", () => {
    const m = estimate({ ...base, interval: { lower: 0, upper: 0.3 } });
    expect(m.lower).toBeNull();
    expect(Number.isFinite(m.upper)).toBe(true);
  });

  it("gives no magnitude without a population", () => {
    expect(magnitude({ ...base, population: null })).toEqual({
      ok: true,
      value: { status: "missing", reason: "population_missing" },
    });
  });

  it("gives no magnitude for a zero dark share", () => {
    expect(magnitude({ ...base, share: 0, interval: { lower: 0, upper: 0.02 } })).toEqual({
      ok: true,
      value: { status: "missing", reason: "zero_dark_share" },
    });
  });

  it("returns typed errors for non-finite or impossible input", () => {
    expect(magnitude({ ...base, population: Number.NaN }).ok).toBe(false);
    expect(magnitude({ ...base, durationHours: 0 }).ok).toBe(false);
    expect(magnitude({ ...base, share: 1.5 }).ok).toBe(false);
  });
});
