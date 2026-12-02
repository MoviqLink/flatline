import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { makeFact, isUnitInterval } from "./fact.js";
import type { Certainty, Fact, Unit } from "./fact.js";

const units: readonly Unit[] = [
  "probability",
  "share",
  "count",
  "log10 person-hours",
  "hertz",
  "megawatts",
  "seconds",
  "ratio",
  "zone-hours",
  "events",
  "alarms per 1,000 zone-hours",
];
const certainties: readonly Certainty[] = ["official", "measured", "inferred", "reference"];

const unit = fc.constantFrom(...units);
const anyFinite = fc.double({ noNaN: true, noDefaultInfinity: true });
const epoch = fc.integer({ min: 0, max: 4_102_444_800 });

// Values that include the bad cases: out of range, -0, NaN, infinities.
const anyNumber = fc.oneof(anyFinite, fc.constantFrom(-0, NaN, Infinity, -Infinity, 1, 0));

const input = fc.record({
  value: anyNumber,
  unit,
  sourceId: fc.array(fc.string({ maxLength: 8 }), { maxLength: 5 }),
  observedAt: epoch,
  retrievedAt: epoch,
  certainty: fc.constantFrom(...certainties),
});

describe("makeFact (property)", () => {
  it("never produces a probability or share outside 0..1", () => {
    // **Validates: Requirements 2.1, 2.6**
    fc.assert(
      fc.property(input, (i) => {
        const r = makeFact(i);
        if (r.ok && isUnitInterval(r.value.unit)) {
          expect(r.value.value).toBeGreaterThanOrEqual(0);
          expect(r.value.value).toBeLessThanOrEqual(1);
        }
        if (!r.ok) expect(r.error.code).toMatch(/^(non_finite_input|out_of_range)$/);
      }),
    );
  });

  it("accepts every finite value in range and rejects the rest, as a value, without throwing", () => {
    // **Validates: Requirements 1.8, 2.1**
    fc.assert(
      fc.property(input, (i) => {
        const inRange = !isUnitInterval(i.unit) || (i.value >= 0 && i.value <= 1);
        expect(makeFact(i).ok).toBe(Number.isFinite(i.value) && inRange);
      }),
    );
  });

  it("round-trips through JSON as the identity, with sourceId ascending", () => {
    // **Validates: Requirements 2.4, 24.2, 24.3**
    fc.assert(
      fc.property(input, (i) => {
        const r = makeFact(i);
        fc.pre(r.ok);
        if (!r.ok) return;
        const fact: Fact = r.value;
        expect(JSON.parse(JSON.stringify(fact))).toStrictEqual(fact);
        expect(fact.sourceId).toStrictEqual([...fact.sourceId].sort());
      }),
    );
  });
});

describe("makeFact", () => {
  it("turns negative zero into zero", () => {
    const r = makeFact({
      value: -0,
      unit: "share",
      sourceId: ["a"],
      observedAt: 300,
      retrievedAt: 600,
      certainty: "inferred",
    });
    expect(r.ok && Object.is(r.value.value, 0)).toBe(true);
  });

  it("names the field when a number is not finite", () => {
    const r = makeFact({
      value: 0.5,
      unit: "share",
      sourceId: [],
      observedAt: 300,
      retrievedAt: NaN,
      certainty: "inferred",
    });
    expect(r).toStrictEqual({
      ok: false,
      error: { code: "non_finite_input", path: "retrievedAt" },
    });
  });
});
