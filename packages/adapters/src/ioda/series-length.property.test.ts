import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  iodaSeriesArb,
  smallZoneArb,
  type RawIodaSeriesShape,
} from "../test-support/generators.js";
import { parseSignals } from "./adapter.js";

const RUNS = { numRuns: 100 };

/** A source series that the adapter must skip, so only kept series are compared. */
const invalidSeriesArb: fc.Arbitrary<unknown> = fc.oneof(
  iodaSeriesArb.map((s) => ({ ...s, values: [...s.values, [1, 2]] })),
  iodaSeriesArb.map((s) => ({ ...s, step: 0 })),
);

interface Tagged {
  readonly source: unknown;
  readonly valid: RawIodaSeriesShape | null;
}

const taggedArb: fc.Arbitrary<Tagged> = fc.oneof(
  { arbitrary: iodaSeriesArb.map((s): Tagged => ({ source: s, valid: s })), weight: 3 },
  { arbitrary: invalidSeriesArb.map((s): Tagged => ({ source: s, valid: null })), weight: 1 },
);

describe("Property 6: IODA series length is preserved", () => {
  // Feature: witness-adapters, Property 6: IODA series length is preserved
  // **Validates: Requirements 6.1, 6.6, 10.6**
  it("each returned series has as many values as its kept source series", () => {
    fc.assert(
      fc.property(
        fc.array(fc.oneof(taggedArb, fc.array(taggedArb, { maxLength: 3 })), { maxLength: 6 }),
        smallZoneArb,
        (items, zone) => {
          const flat: Tagged[] = items.flatMap((i) => (Array.isArray(i) ? i : [i]));
          const kept = flat.flatMap((t) => (t.valid === null ? [] : [t.valid]));
          const data = items.map((i) => (Array.isArray(i) ? i.map((t) => t.source) : i.source));

          const result = parseSignals({ type: "signals", error: null, data }, zone);
          expect(result.ok).toBe(true);
          if (!result.ok) return;

          const out = result.witness.series;
          expect(out.length).toBe(kept.length);
          out.forEach((series, idx) => {
            expect(series.kind).toBe("regular");
            if (series.kind !== "regular") return;
            expect(series.values.length).toBe(kept[idx]?.values.length);
          });
        },
      ),
      RUNS,
    );
  });
});
