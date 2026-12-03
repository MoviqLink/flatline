// Property 1: Written bundles are valid and survive JSON. **Validates: Requirements 9.1**
// Property 2: Every bin has an entry. **Validates: Requirements 9.2**
// Property 3: Same inputs, same bytes. **Validates: Requirements 5.1, 7.4, 9.3**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { validateReplayBundle } from "@flatline/catalog-types";
import { buildBundle } from "./bundle.ts";
import { makeInput } from "./testkit.ts";

const shapes = fc
  .record({
    bins: fc.integer({ min: 2, max: 14 }),
    probes: fc.integer({ min: 0, max: 8 }),
    darkFrom: fc.integer({ min: 0, max: 14 }),
    dark: fc.integer({ min: 0, max: 8 }),
    sensors: fc.integer({ min: 0, max: 4 }),
    stride: fc.integer({ min: 1, max: 3 }),
    kind: fc.constantFrom("recorded" as const, "simulation" as const),
  })
  .map((s) => ({ ...s, dark: Math.min(s.dark, s.probes) }));

const RUNS = { numRuns: 25 };

describe("buildBundle properties", () => {
  it("P1: the bundle is valid and survives a JSON round trip", () => {
    fc.assert(
      fc.property(shapes, (s) => {
        const r = buildBundle(makeInput(s, { binStride: s.stride, kind: s.kind }));
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(validateReplayBundle(r.value).ok).toBe(true);
        expect(JSON.parse(JSON.stringify(r.value))).toEqual(r.value);
      }),
      RUNS,
    );
  });

  it("P2: every per-bin structure has an entry for every bin", () => {
    fc.assert(
      fc.property(shapes, (s) => {
        const r = buildBundle(makeInput(s, { binStride: s.stride }));
        if (!r.ok) throw new Error(r.error);
        const keys = r.value.bins.map(String);
        for (const z of r.value.zones) {
          expect(Object.keys(r.value.results[z] ?? {})).toEqual(keys);
          expect(Object.keys(r.value.hindsight[z] ?? {})).toEqual(keys);
          for (const series of r.value.series[z] ?? [])
            expect(series.points).toHaveLength(keys.length);
        }
        expect(Object.keys(r.value.beaconCells)).toEqual(keys);
        expect(Object.keys(r.value.familyCounts)).toEqual(keys);
      }),
      RUNS,
    );
  });

  it("P3: building twice gives the same bytes", () => {
    fc.assert(
      fc.property(shapes, (s) => {
        const a = buildBundle(makeInput(s, { binStride: s.stride, kind: s.kind }));
        const b = buildBundle(makeInput(s, { binStride: s.stride, kind: s.kind }));
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      }),
      RUNS,
    );
  });
});
