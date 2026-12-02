import fc from "fast-check";
import { describe, it } from "vitest";
import { fillOpacity } from "./style.js";

const share = fc.double({ min: 0, max: 1, noNaN: true });
const fillLevel = fc.constantFrom("none" as const, "watch" as const);
const anyShare = fc.oneof(
  share,
  fc.double({ noNaN: false }),
  fc.constantFrom(Number.NaN, Infinity, -Infinity, -0.5, 1.5),
);

describe("fillOpacity properties", () => {
  /**
   * Property 1: Fill opacity is bounded and monotonic in lit share, with no fill at confirmed
   * **Validates: Requirements 7.3, 7.4, 7.5**
   */
  it("is within [0.15, 1], equals 0.15 + 0.85 x share and never falls as share rises", () => {
    fc.assert(
      fc.property(fillLevel, share, share, (level, x, y) => {
        const a = Math.min(x, y);
        const b = Math.max(x, y);
        const oa = fillOpacity(level, a);
        const ob = fillOpacity(level, b);
        if (oa === null || ob === null) return false;
        const inRange = (v: number): boolean => v >= 0.15 && v <= 1;
        return inRange(oa) && inRange(ob) && oa <= ob && Math.abs(oa - (0.15 + 0.85 * a)) < 1e-12;
      }),
    );
  });

  it("stays within [0, 1] for out-of-range, infinite and NaN input", () => {
    fc.assert(
      fc.property(fillLevel, anyShare, (level, s) => {
        const o = fillOpacity(level, s);
        return o !== null && o >= 0 && o <= 1;
      }),
    );
  });

  it("is null (no fill) at confirmed for every share", () => {
    fc.assert(fc.property(anyShare, (s) => fillOpacity("confirmed", s) === null));
  });
});
