import fc from "fast-check";
import { describe, it } from "vitest";

import { deviceEvidence, gatedDeviceEvidence } from "./device-evidence.js";

const p0Arb = fc.double({ min: 0.001, max: 0.999, noNaN: true });

describe("device evidence properties", () => {
  // Feature: detection-engine, Property 2: evidence never falls when k rises at fixed n and p0
  it("Property 2: evidence never falls when k rises", () => {
    // **Validates: Requirements 27.1, 13.1**
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 300 }), p0Arb, fc.nat(), (n, p0, seed) => {
        const k = seed % n;
        return deviceEvidence(n, k + 1, p0) >= deviceEvidence(n, k, p0) - 1e-9;
      }),
    );
  });

  // Feature: detection-engine, Property 7: zero silence gives -ln(n + 1)
  it("Property 7: k = 0 gives -ln(n + 1) for every p0", () => {
    // **Validates: Requirements 27.7, 13.16**
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500 }), p0Arb, (n, p0) => {
        return Math.abs(deviceEvidence(n, 0, p0) + Math.log(n + 1)) < 1e-9;
      }),
    );
  });

  // Feature: detection-engine, Property 6: a stale or unreachable source adds zero
  it("Property 6: a stale or unreachable source adds zero evidence", () => {
    // **Validates: Requirements 27.6, 12.2, 12.3**
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }),
        fc.nat(),
        p0Arb,
        fc.boolean(),
        (n, seed, p0, unreachable) => {
          const k = seed % (n + 1);
          const state = {
            newestObservationAt: unreachable ? 1000 : 0,
            evaluatedAt: 1000,
            maxAgeSeconds: 100,
            unreachable,
          };
          const r = gatedDeviceEvidence(state, n, k, p0);
          return r.evidence === 0 && r.n === 0 && r.k === 0 && r.status !== "fresh";
        },
      ),
    );
  });
});
