// Generators of valid level payloads (energy-charts and Red Eléctrica) for property tests.

import fc from "fast-check";

/** Strictly increasing integer times, regular (constant step) or irregular. */
export const timesArb: fc.Arbitrary<number[]> = fc.oneof(
  fc
    .tuple(
      fc.integer({ min: 1_600_000_000, max: 1_800_000_000 }),
      fc.integer({ min: 1, max: 3600 }),
      fc.integer({ min: 1, max: 40 }),
    )
    .map(([from, step, n]) => Array.from({ length: n }, (_, i) => from + i * step)),
  fc
    .tuple(
      fc.integer({ min: 1_600_000_000, max: 1_800_000_000 }),
      fc.array(fc.integer({ min: 1, max: 3600 }), { minLength: 1, maxLength: 40 }),
    )
    .map(([from, gaps]) => {
      const out = [from];
      for (const g of gaps) out.push((out[out.length - 1] as number) + g);
      return out;
    }),
);

export const levelValueArb: fc.Arbitrary<number | null> = fc.oneof(
  { weight: 3, arbitrary: fc.double({ min: -1e6, max: 1e6, noNaN: true }) },
  { weight: 1, arbitrary: fc.constant(null) },
);

/** A valid energy-charts public_power payload. */
export const publicPowerPayloadArb = timesArb.chain((times) =>
  fc
    .array(
      fc.record({
        name: fc.string({ minLength: 1, maxLength: 12 }),
        data: fc.array(levelValueArb, { minLength: times.length, maxLength: times.length }),
      }),
      { maxLength: 6 },
    )
    .map((production_types) => ({ unix_seconds: times, production_types })),
);

/** A valid energy-charts frequency payload. */
export const frequencyPayloadArb = timesArb.chain((times) =>
  fc
    .array(levelValueArb, { minLength: times.length, maxLength: times.length })
    .map((data) => ({ unix_seconds: times, data })),
);

type DemandValue = number | null | undefined;

const demandValueArb: fc.Arbitrary<DemandValue> = fc.oneof(
  { weight: 3, arbitrary: fc.double({ min: 0, max: 1e5, noNaN: true }) },
  fc.constant(null),
  fc.constant(undefined),
);

/** A valid Red Eléctrica demand payload. A value that is undefined is left out of the row. */
export const demandPayloadArb = timesArb.chain((times) =>
  fc
    .array(fc.tuple(demandValueArb, demandValueArb, demandValueArb), {
      minLength: times.length,
      maxLength: times.length,
    })
    .map((triples) => ({
      lastUpdate: "2025-12-02T12:13:03.000+01:00",
      values: times.map((timestamp, i) => {
        const [real, forecast, scheduled] = triples[i] as [DemandValue, DemandValue, DemandValue];
        const row: Record<string, unknown> = { timestamp };
        if (real !== undefined) row["real"] = real;
        if (forecast !== undefined) row["forecast"] = forecast;
        if (scheduled !== undefined) row["scheduled"] = scheduled;
        return row;
      }),
    })),
);
