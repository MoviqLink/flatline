import { describe, expect, it } from "vitest";
import { betaInterval, betaMatch, betaMeanVariance, betaQuantile } from "./beta.js";
import { lgamma } from "./gamma.js";
import { lnIncompleteBeta } from "./incomplete-beta.js";
import { mad, median } from "./median.js";
import { lnPhiDifference, lnUpperTail } from "./normal.js";

describe("median and mad", () => {
  it("takes the mean of the two central values for an even count", () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([])).toBeNull();
  });

  it("gives a MAD of 0 for a flat series and the hand value otherwise", () => {
    // Silent probes per bin in the Iberian pre-onset window: almost always 1.
    expect(mad([1, 1, 1, 1, 2, 1, 1])).toBe(0);
    // median 3, deviations 2 1 0 1 6 -> sorted 0 1 1 2 6 -> median 1
    expect(mad([1, 2, 3, 4, 9])).toBe(1);
    expect(mad([])).toBeNull();
  });
});

describe("lgamma", () => {
  it("matches known values", () => {
    expect(lgamma(1)).toBeCloseTo(0, 13);
    expect(lgamma(5)).toBeCloseTo(Math.log(24), 13);
    expect(lgamma(0.5)).toBeCloseTo(Math.log(Math.sqrt(Math.PI)), 13);
    expect(lgamma(0.01)).toBeCloseTo(4.599479878042021, 11); // ln Gamma(0.01) = ln(99.4326...)
    expect(Number.isNaN(lgamma(0))).toBe(true);
  });
});

describe("regularised incomplete beta", () => {
  it("I(0.1; 5, 7) equals the binomial tail P(Bin(11, 0.1) >= 5)", () => {
    // sum over k = 5..11 of C(11, k) 0.1^k 0.9^(11 - k), worked by hand: 0.0027509635
    const tail =
      462 * 0.1 ** 5 * 0.9 ** 6 +
      462 * 0.1 ** 6 * 0.9 ** 5 +
      330 * 0.1 ** 7 * 0.9 ** 4 +
      165 * 0.1 ** 8 * 0.9 ** 3 +
      55 * 0.1 ** 9 * 0.9 ** 2 +
      11 * 0.1 ** 10 * 0.9 +
      0.1 ** 11;
    expect(tail).toBeCloseTo(0.0027509635, 10);
    const { lnI, lnOneMinusI } = lnIncompleteBeta(0.1, 5, 7);
    expect(Math.exp(lnI)).toBeCloseTo(tail, 12);
    expect(lnOneMinusI).toBeCloseTo(Math.log1p(-tail), 12);
  });

  it("handles the ends and keeps a far tail in log space", () => {
    expect(lnIncompleteBeta(0, 2, 3)).toStrictEqual({ lnI: -Infinity, lnOneMinusI: 0 });
    expect(lnIncompleteBeta(1, 2, 3)).toStrictEqual({ lnI: 0, lnOneMinusI: -Infinity });
    // I_x(1, 1) = x, so ln(1 - I) at x = 1 - 1e-12 is ln(1e-12) with no cancellation.
    expect(lnIncompleteBeta(1 - 1e-12, 1, 1).lnOneMinusI).toBeCloseTo(Math.log(1e-12), 3);
  });
});

describe("Beta mean, variance, match and interval", () => {
  it("0 silent of 3 under a Jeffreys prior is Beta(0.5, 3.5)", () => {
    const { mean, variance } = betaMeanVariance(0.5, 3.5);
    expect(mean).toBeCloseTo(0.125, 12);
    expect(Math.sqrt(variance)).toBeCloseTo(0.148, 3);
    const shape = betaMatch(mean, variance);
    expect(shape?.a).toBeCloseTo(0.5, 10);
    expect(shape?.b).toBeCloseTo(3.5, 10);
    const interval = betaInterval(mean, variance);
    expect(interval.lower).toBeCloseTo(0.000603, 6);
    expect(interval.upper).toBeCloseTo(0.444, 3);
    expect(interval.intervalWidened).toBe(false);
    expect(interval.fullRangeNoBetaFit).toBe(false);
  });

  it("widens Beta(0.01, 1) so that the upper end reaches the mean", () => {
    const { mean, variance } = betaMeanVariance(0.01, 1);
    expect(mean).toBeCloseTo(0.0099, 4);
    expect(betaQuantile(0.95, 0.01, 1)).toBeCloseTo(0.0059, 4); // 0.95^100
    const interval = betaInterval(mean, variance);
    expect(interval.upper).toBe(mean);
    expect(interval.intervalWidened).toBe(true);
    expect(interval.lower).toBeLessThan(mean);
  });

  it("returns the full range and says so when no Beta fits", () => {
    const flat = { lower: 0, upper: 1, intervalWidened: false, fullRangeNoBetaFit: true };
    expect(betaInterval(0, 0.1)).toStrictEqual(flat); // mean on the edge
    expect(betaInterval(0.5, 0)).toStrictEqual(flat); // no spread
    expect(betaInterval(0.5, 0.25)).toStrictEqual(flat); // variance at mean * (1 - mean)
    expect(betaMatch(0.2, 0.2)).toBeNull();
  });
});

describe("normal tails", () => {
  it("lnUpperTail matches known values in both tails", () => {
    expect(Math.exp(lnUpperTail(0))).toBeCloseTo(0.5, 14);
    expect(Math.exp(lnUpperTail(4)) / 3.167124183e-5).toBeCloseTo(1, 8);
    expect(Math.exp(lnUpperTail(-4))).toBeCloseTo(1 - 3.167124183e-5, 12);
    expect(Math.exp(lnUpperTail(6)) / 9.865876e-10).toBeCloseTo(1, 6);
    expect(lnUpperTail(Infinity)).toBe(-Infinity);
  });

  it("lnPhiDifference in the far upper tail: Phi(14) - Phi(4) = 3.16712e-5", () => {
    expect(Math.exp(lnPhiDifference(4, 10)) / 3.16712e-5).toBeCloseTo(1, 5);
  });

  it("lnPhiDifference in the far lower tail: Phi(6) - Phi(-4) = 0.99997", () => {
    // 1 - Q(6) - Q(4) = 1 - 9.865876e-10 - 3.167124183e-5 = 0.9999683277
    expect(Math.exp(lnPhiDifference(-4, 10))).toBeCloseTo(0.99997, 5);
    expect(lnPhiDifference(-4, 10)).toBeCloseTo(Math.log(0.9999683277), 9);
  });

  it("lnPhiDifference across zero and for tiny D", () => {
    expect(Math.exp(lnPhiDifference(-1, 2))).toBeCloseTo(0.6826894921, 10);
    expect(lnPhiDifference(0, 1e-12)).toBeCloseTo(Math.log(1e-12) - 0.9189385332, 6);
    expect(lnPhiDifference(1, 0)).toBe(-Infinity);
  });
});
