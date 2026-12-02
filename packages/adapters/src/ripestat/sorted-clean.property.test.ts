import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isoFromEpoch, epochSecondsArb, smallZoneArb } from "../test-support/generators.js";
import { parseCountryRoutingStats } from "./adapter.js";

/** A counter: a valid count, the -1 sentinel, null, or absent. */
const dirtyCounterArb: fc.Arbitrary<number | null | undefined> = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 1_000_000 }) },
  fc.constant(-1),
  fc.constant(null),
  fc.constant(undefined),
);

const dirtyItemArb = fc
  .record({
    t: epochSecondsArb,
    v4_prefixes_ris: dirtyCounterArb,
    v6_prefixes_ris: dirtyCounterArb,
    asns_ris: dirtyCounterArb,
  })
  .map(({ t, ...counters }) => ({
    timeline: [{ starttime: isoFromEpoch(t), endtime: isoFromEpoch(t + 300) }],
    ...counters,
  }));

const dirtyResponseArb = fc
  .array(dirtyItemArb, { maxLength: 20 })
  .map((stats) => ({ status: "ok", data: { stats } }));

describe("ripestat series are sorted and clean", () => {
  // Feature: witness-adapters, Property 7: RIPEstat series are sorted and clean
  // **Validates: Requirements 7.3, 7.6, 10.7**
  it("sorts points by t ascending and drops -1 and null values", () => {
    fc.assert(
      fc.property(dirtyResponseArb, smallZoneArb, (response, zone) => {
        const result = parseCountryRoutingStats(response, zone);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        for (const series of result.witness.series) {
          if (series.kind !== "irregular") continue;
          for (let i = 0; i < series.points.length; i += 1) {
            const p = series.points[i];
            expect(p).toBeDefined();
            if (!p) continue;
            expect(p.value).not.toBe(-1);
            expect(p.value).not.toBeNull();
            if (i > 0) {
              const prev = series.points[i - 1];
              expect(prev !== undefined && prev.t <= p.t).toBe(true);
            }
          }
        }
      }),
      { numRuns: 200 },
    );
  });
});
