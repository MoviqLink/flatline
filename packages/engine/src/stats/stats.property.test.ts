import fc from "fast-check";
import { describe, it } from "vitest";
import { betaInterval, betaQuantile } from "./beta.js";
import { lnIncompleteBeta } from "./incomplete-beta.js";
import { lnPhiDifference } from "./normal.js";

const shape = fc.double({ min: 0.05, max: 60, noNaN: true });
const unit = fc.double({ min: 0, max: 1, noNaN: true });

describe("incomplete beta properties", () => {
  it("is monotone in x and stays within [0, 1], and its two tails add to 1", () => {
    // **Validates: Requirements 3, 15, 44**
    fc.assert(
      fc.property(shape, shape, unit, unit, (a, b, u, v) => {
        const [x, y] = u <= v ? [u, v] : [v, u];
        const lo = lnIncompleteBeta(x, a, b);
        const hi = lnIncompleteBeta(y, a, b);
        const tol = 1e-9;
        const inRange = (l: number): boolean => l <= 1e-12 && !Number.isNaN(l);
        const sums = Math.abs(Math.exp(hi.lnI) + Math.exp(hi.lnOneMinusI) - 1) < 1e-9;
        return (
          hi.lnI >= lo.lnI - tol &&
          hi.lnOneMinusI <= lo.lnOneMinusI + tol &&
          inRange(lo.lnI) &&
          inRange(hi.lnI) &&
          inRange(lo.lnOneMinusI) &&
          inRange(hi.lnOneMinusI) &&
          sums
        );
      }),
      { numRuns: 300 },
    );
  });
});

describe("beta quantile and interval properties", () => {
  it("the quantile inverts the distribution function", () => {
    // Stated tolerance: |I(q) - p| < 1e-9. Shapes start at 0.5: below that the density grows
    // without bound at an end, so one double step in q moves the distribution function by more
    // than the tolerance, and the quantile cannot be pinned to 1e-9 in probability.
    // **Validates: Requirements 15, 44**
    fc.assert(
      fc.property(
        fc.double({ min: 0.5, max: 60, noNaN: true }),
        fc.double({ min: 0.5, max: 60, noNaN: true }),
        fc.double({ min: 0.001, max: 0.999, noNaN: true }),
        (a, b, p) => {
          const q = betaQuantile(p, a, b);
          const cdf = Math.exp(lnIncompleteBeta(q, a, b).lnI);
          return q >= 0 && q <= 1 && Math.abs(cdf - p) < 1e-9;
        },
      ),
      { numRuns: 200 },
    );
  });

  it("the interval lies in [0, 1] and contains the estimate", () => {
    // **Validates: Requirements 15, 44**
    const mean = fc.double({ min: 1e-6, max: 1 - 1e-6, noNaN: true });
    const fraction = fc.double({ min: 1e-4, max: 0.999, noNaN: true });
    fc.assert(
      fc.property(mean, fraction, (m, f) => {
        const i = betaInterval(m, f * m * (1 - m));
        return (
          i.lower >= 0 && i.upper <= 1 && i.lower <= m && m <= i.upper && !i.fullRangeNoBetaFit
        );
      }),
      { numRuns: 200 },
    );
  });

  it("the interval is the flagged full range when no Beta fits", () => {
    // **Validates: Requirements 15**
    fc.assert(
      fc.property(
        fc.double({ min: -1, max: 2, noNaN: true }),
        fc.double({ min: -1, max: 2, noNaN: true }),
        (m, v) => {
          const i = betaInterval(m, v);
          const fits = m > 0 && m < 1 && v > 0 && v < m * (1 - m);
          return fits || (i.lower === 0 && i.upper === 1 && i.fullRangeNoBetaFit);
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("lnPhiDifference properties", () => {
  const z = fc.double({ min: -38, max: 38, noNaN: true });
  const d = fc.double({ min: 0.01, max: 80, noNaN: true });

  it("is finite for every finite pair", () => {
    // **Validates: Requirements 3, 44**
    fc.assert(
      fc.property(z, d, (zz, dd) => Number.isFinite(lnPhiDifference(zz, dd))),
      { numRuns: 500 },
    );
  });

  it("is symmetric under the mirror of its arguments", () => {
    // **Validates: Requirements 3, 44**
    fc.assert(
      fc.property(z, d, (zz, dd) => {
        const left = lnPhiDifference(zz, dd);
        const right = lnPhiDifference(-(zz + dd), dd);
        return Math.abs(left - right) <= 1e-8 * Math.max(1, Math.abs(left));
      }),
      { numRuns: 500 },
    );
  });
});
