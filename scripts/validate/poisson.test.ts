import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { poissonCdf, poissonUpperMean, upperRatePer1000 } from "./poisson.ts";

describe("exact one-sided 95 % Poisson upper limit", () => {
  it("gives 2.996, 4.744 and 6.296 for 0, 1 and 2 alarms", () => {
    expect(poissonUpperMean(0)).toBeCloseTo(2.9957, 3);
    expect(poissonUpperMean(1)).toBeCloseTo(4.7439, 3);
    expect(poissonUpperMean(2)).toBeCloseTo(6.2958, 3);
  });

  it("is 2.996 per N for no alarm, per 1,000 zone-hours, and never zero", () => {
    expect(upperRatePer1000(0, 16_592)).toBeCloseTo((2.9957 / 16_592) * 1000, 4);
    expect(upperRatePer1000(0, 100)).toBeGreaterThan(0);
  });

  it("rejects a count that is not a non-negative integer and zero zone-hours", () => {
    expect(() => poissonUpperMean(-1)).toThrow(RangeError);
    expect(() => poissonUpperMean(1.5)).toThrow(RangeError);
    expect(() => upperRatePer1000(0, 0)).toThrow(RangeError);
  });

  it("is the mean at which k or fewer has probability 0.05, and rises with k (property)", () => {
    // **Validates: Requirements 26.8, 40.6**
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 60 }), (k) => {
        const mean = poissonUpperMean(k);
        expect(poissonCdf(k, mean)).toBeCloseTo(0.05, 9);
        expect(poissonUpperMean(k + 1)).toBeGreaterThan(mean);
        expect(mean).toBeGreaterThan(k);
      }),
    );
  });
});
