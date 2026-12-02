import fc from "fast-check";
import { describe, it } from "vitest";
import { binToPosition, positionToBin, stepBin } from "./scrubber";

// Property 7: Scrubber position and Bin index convert back and forth without loss.
// Bin lists have 1 to 500 Bins and uneven gaps (60 s to 3 h between neighbours).

const binsArb = fc
  .array(fc.integer({ min: 60, max: 10_800 }), { minLength: 0, maxLength: 499 })
  .chain((gaps) =>
    fc.integer({ min: 1_700_000_000, max: 1_800_000_000 }).map((start) => {
      const bins = [start];
      for (const g of gaps) bins.push((bins[bins.length - 1] as number) + g);
      return bins;
    }),
  );

const widthArb = fc.double({ min: 1, max: 5000, noNaN: true });
const runs = { numRuns: 200 };

describe("scrubber round trip (Property 7)", () => {
  it("**Validates: Requirements 10.6** bin -> position -> bin is the identity on unrounded positions", () => {
    fc.assert(
      fc.property(binsArb, widthArb, (bins, width) => {
        for (let i = 0; i < bins.length; i++) {
          if (positionToBin(binToPosition(i, bins, width), bins, width) !== i) return false;
        }
        return true;
      }),
      runs,
    );
  });

  it("**Validates: Requirements 10.6** whole-pixel position -> bin never decreases", () => {
    fc.assert(
      fc.property(binsArb, fc.integer({ min: 1, max: 3000 }), (bins, width) => {
        let prev = -1;
        for (let px = 0; px <= width; px++) {
          const b = positionToBin(px, bins, width);
          if (b < prev) return false;
          prev = b;
        }
        return true;
      }),
      runs,
    );
  });

  it("**Validates: Requirements 10.6** whole-pixel positions reach every bin when pixels >= bins", () => {
    fc.assert(
      fc.property(binsArb, fc.integer({ min: 0, max: 2500 }), (bins, extra) => {
        const width = bins.length + extra;
        const seen = new Set<number>();
        for (let px = 0; px <= width; px++) seen.add(positionToBin(px, bins, width));
        return seen.size === bins.length;
      }),
      runs,
    );
  });

  it("**Validates: Requirements 10.6** a keyboard step moves exactly one bin, clamped at the ends", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500 }), fc.nat(600), (count, raw) => {
        const index = raw % count;
        const right = stepBin(index, count, "right");
        const left = stepBin(index, count, "left");
        return (
          right === Math.min(index + 1, count - 1) &&
          left === Math.max(index - 1, 0) &&
          Math.abs(right - index) <= 1 &&
          Math.abs(left - index) <= 1
        );
      }),
      runs,
    );
  });
});
