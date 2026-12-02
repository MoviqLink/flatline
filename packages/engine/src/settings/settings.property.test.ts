import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { canonicalJson, hashSettings } from "./settings-hash.js";
import { transitionProbabilities } from "./settings.js";

/** The same value with the keys of every object in another order. */
function reorder(value: unknown, turn: number): unknown {
  if (Array.isArray(value)) return value.map((item) => reorder(item, turn));
  if (typeof value === "object" && value !== null) {
    const keys = Object.keys(value);
    const shift = keys.length === 0 ? 0 : turn % keys.length;
    const rotated = [...keys.slice(shift), ...keys.slice(0, shift)].reverse();
    const source = value as Record<string, unknown>;
    return Object.fromEntries(rotated.map((key) => [key, reorder(source[key], turn)]));
  }
  return value;
}

describe("canonical JSON and the settings hash", () => {
  it("do not depend on the key order of the input", () => {
    // **Validates: Requirements 25.10**
    fc.assert(
      fc.property(fc.jsonValue(), fc.nat(50), (value, turn) => {
        const other = reorder(value, turn);
        expect(canonicalJson(other)).toBe(canonicalJson(value));
        expect(hashSettings(other)).toBe(hashSettings(value));
      }),
    );
  });

  it("always give 8 lowercase hex characters", () => {
    // **Validates: Requirements 25.10**
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        expect(hashSettings(value)).toMatch(/^[0-9a-f]{8}$/);
      }),
    );
  });
});

describe("derived transition probabilities", () => {
  const positive = fc.double({ min: 1e-9, max: 1e9, noNaN: true });

  it("lie strictly between 0 and 1 for every positive pair, or the pair is refused", () => {
    // **Validates: Requirements 25.14, 35.2**
    fc.assert(
      fc.property(positive, positive, (outagesPerZoneYear, expectedOutageHours) => {
        const result = transitionProbabilities(outagesPerZoneYear, expectedOutageHours);
        const pIn = outagesPerZoneYear / 105_192;
        const pOut = 1 / (expectedOutageHours * 12);
        if (result.ok) {
          expect(result.value.pIn).toBeGreaterThan(0);
          expect(result.value.pIn).toBeLessThan(1);
          expect(result.value.pOut).toBeGreaterThan(0);
          expect(result.value.pOut).toBeLessThan(1);
          expect(result.value.resting).toBeGreaterThan(0);
          expect(result.value.resting).toBeLessThan(1);
        } else {
          // Refused only when the exact formula is not a probability.
          expect(pIn >= 1 || pOut >= 1).toBe(true);
        }
      }),
    );
  });

  it("are accepted for every pair that the formulas map into 0 to 1", () => {
    // **Validates: Requirements 25.14**
    fc.assert(
      fc.property(
        fc.double({ min: 1e-6, max: 1e5, noNaN: true }),
        fc.double({ min: 0.1, max: 1e6, noNaN: true }),
        (outagesPerZoneYear, expectedOutageHours) => {
          expect(transitionProbabilities(outagesPerZoneYear, expectedOutageHours).ok).toBe(true);
        },
      ),
    );
  });
});
