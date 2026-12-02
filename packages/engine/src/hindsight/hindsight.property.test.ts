import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { atlasBin, hindsightOf, liveRun, unlabelled } from "./hindsight.testkit.js";

const silentRuns = fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: 8 });

describe("hindsight properties", () => {
  it("with no late observations the hindsight curve equals the real-time curve, apart from the label", () => {
    // **Validates: Requirements 23.1, 24**
    fc.assert(
      fc.property(silentRuns, (ks) => {
        const obs = ks.map((k, i) => atlasBin(i, k));
        const live = liveRun(
          obs.map((o) => [o]),
          [],
        );
        const curve = hindsightOf(ks.length - 1, obs);
        expect(curve.map(unlabelled)).toEqual(live.results.map(unlabelled));
        expect(curve.every((r) => r.hindsight)).toBe(true);
      }),
      { numRuns: 25 },
    );
  });

  it("running hindsight twice gives the same output", () => {
    // **Validates: Requirements 23.2**
    fc.assert(
      fc.property(silentRuns, (ks) => {
        const obs = ks.map((k, i) => atlasBin(i, k));
        expect(hindsightOf(ks.length - 1, obs)).toEqual(hindsightOf(ks.length - 1, obs));
      }),
      { numRuns: 25 },
    );
  });
});
