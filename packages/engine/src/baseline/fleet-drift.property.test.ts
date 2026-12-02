/** Piece 2 properties (tasks.md Task 12). */
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import { updateFleetDrift } from "./fleet-drift.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

const sizes = fc.array(fc.integer({ min: 0, max: 100_000 }), { minLength: 1, maxLength: 300 });

describe("Piece 2 properties", () => {
  it("**Validates: Requirements 11.9** the estimate stays between the smallest and largest input", () => {
    fc.assert(
      fc.property(sizes, (xs) => {
        let f: number | null = null;
        for (const x of xs) f = updateFleetDrift(f, x, settings, false);
        const eps = 1e-9 * Math.max(1, ...xs);
        expect(f as number).toBeGreaterThanOrEqual(Math.min(...xs) - eps);
        expect(f as number).toBeLessThanOrEqual(Math.max(...xs) + eps);
      }),
    );
  });

  it("**Validates: Requirements 11.9** a constant input is approached and never passed", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000 }),
        fc.integer({ min: 0, max: 100_000 }),
        (start, c) => {
          let f: number | null = start;
          let gap = Math.abs(start - c);
          for (let i = 0; i < 5000; i++) {
            f = updateFleetDrift(f, c, settings, false);
            const g = Math.abs((f as number) - c);
            expect(g).toBeLessThanOrEqual(gap);
            gap = g;
          }
          if (start === c) expect(f).toBe(c);
          else expect(gap).toBeLessThan(Math.abs(start - c));
        },
      ),
      { numRuns: 30 },
    );
  });

  it("**Validates: Requirements 11.10** a frozen drift is unchanged by any sequence of inputs", () => {
    fc.assert(
      fc.property(fc.option(fc.double({ min: 0, max: 1e6, noNaN: true })), sizes, (start, xs) => {
        let f = start;
        for (const x of xs) f = updateFleetDrift(f, x, settings, true);
        expect(f).toBe(start);
      }),
    );
  });
});
