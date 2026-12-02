import fc from "fast-check";
import { describe, it } from "vitest";
import { compareValues } from "./compare-tool.ts";
import { RATIO_TOLERANCE } from "./tolerance.ts";

const RUNS = { numRuns: 200 };

const finite = fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e6, max: 1e6 });
const nonFinite = fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY);

// Feature: outage-lab, Property 3: compare's pass flag agrees exactly with the tolerance rule
describe("Feature: outage-lab, Property 3", () => {
  it("ratios pass exactly when the printed difference is within the printed tolerance", () => {
    // **Validates: Requirements 7.1, 7.2, 7.3, 10.7**
    fc.assert(
      fc.property(finite, finite, (engine, target) => {
        const c = compareValues("number", { kind: "number", value: engine }, target);
        return (
          c.tolerance === RATIO_TOLERANCE &&
          c.absoluteDifference === Math.abs(engine - target) &&
          c.pass === c.absoluteDifference <= c.tolerance
        );
      }),
      RUNS,
    );
  });

  it("ratios that differ by a small offset pass and by a large offset fail", () => {
    // **Validates: Requirements 7.1, 7.2, 7.3, 10.7**
    fc.assert(
      fc.property(
        fc.double({ noNaN: true, noDefaultInfinity: true, min: 0, max: 1 }),
        fc.double({ noNaN: true, noDefaultInfinity: true, min: 0, max: 0.019 }),
        fc.double({ noNaN: true, noDefaultInfinity: true, min: 0.021, max: 1 }),
        fc.boolean(),
        (target, small, large, up) => {
          const sign = up ? 1 : -1;
          const near = compareValues(
            "number",
            { kind: "number", value: target + sign * small },
            target,
          );
          const far = compareValues(
            "number",
            { kind: "number", value: target + sign * large },
            target,
          );
          return near.pass && !far.pass;
        },
      ),
      RUNS,
    );
  });

  it("counts pass only when equal, with tolerance 0", () => {
    // **Validates: Requirements 7.1, 7.2, 7.3, 10.7**
    fc.assert(
      fc.property(fc.integer(), fc.integer(), (engine, target) => {
        const c = compareValues("count", { kind: "count", value: engine }, target);
        return c.tolerance === 0 && c.pass === (engine === target);
      }),
      RUNS,
    );
  });

  it("lists and window starts pass only when equal", () => {
    // **Validates: Requirements 7.1, 7.2, 7.3, 10.7**
    const list = fc.array(fc.string(), { maxLength: 6 });
    fc.assert(
      fc.property(list, list, (engine, target) => {
        const c = compareValues("list", { kind: "list", value: engine }, target);
        return c.tolerance === 0 && c.pass === (JSON.stringify(engine) === JSON.stringify(target));
      }),
      RUNS,
    );
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 4_000_000_000 }),
        fc.integer({ min: 0, max: 4_000_000_000 }),
        (a, b) => {
          const iso = (s: number) => new Date(s * 1000).toISOString().replace(".000Z", "Z");
          const c = compareValues("windowStart", { kind: "windowStart", value: a }, iso(b));
          return c.tolerance === 0 && c.pass === (a === b);
        },
      ),
      RUNS,
    );
  });

  it("a non-finite number never passes and carries a reason", () => {
    // **Validates: Requirements 7.1, 7.2, 7.3, 10.7**
    fc.assert(
      fc.property(
        fc.constantFrom("number", "count" as const),
        nonFinite,
        finite,
        fc.boolean(),
        (kind, bad, good, badOnEngine) => {
          const engine = badOnEngine ? bad : good;
          const target = badOnEngine ? good : bad;
          const c = compareValues(kind, { kind, value: engine }, target);
          return !c.pass && typeof c.reason === "string" && c.reason.length > 0;
        },
      ),
      RUNS,
    );
  });
});
