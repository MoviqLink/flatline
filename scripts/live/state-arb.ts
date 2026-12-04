// TEST SUPPORT. fast-check generators of a state file, with hostile text in every free field.
import fc from "fast-check";
import type { GridZone, NoGridFeed } from "@flatline/catalog-types";
import type { StateFile, StateKind, StateLevel, StateZone } from "@flatline/catalog-types";

const HOSTILE = [
  "a&b<script>x</script>",
  "https://example.test/x",
  "http://a.b",
  "&&&&&&&&&&",
  "\"'<>",
];
export const text = fc.oneof(
  fc.string({ maxLength: 220 }),
  fc.constantFrom(...HOSTILE),
  fc.string({ minLength: 200, maxLength: 220 }),
);
const word = text.filter((s) => s.length > 0);

const fact = <U extends "probability" | "share" | "megawatts">(unit: U, min = 0, max = 1) =>
  fc.record({
    value: fc.double({ min, max, noNaN: true }),
    unit: fc.constant(unit),
    sourceId: fc.array(word, { minLength: 1, maxLength: 3 }),
    observedAt: fc.integer({ min: 1_700_000_000, max: 1_900_000_000 }),
    retrievedAt: fc.integer({ min: 1_700_000_000, max: 1_900_000_000 }),
    certainty: fc.constantFrom("measured", "inferred", "official", "reference"),
  });

const kind: fc.Arbitrary<StateKind> = fc.record({
  value: fc.constantFrom("electrical", "internet_disruption", "undetermined"),
  label: fc.constantFrom("power", "network", "undetermined"),
  statistic: fc.double({ min: -50, max: 50, noNaN: true }),
  lowerThreshold: fc.double({ min: -5, max: 0, noNaN: true }),
  upperThreshold: fc.double({ min: 0, max: 5, noNaN: true }),
});

const zone: fc.Arbitrary<StateZone> = fc.record({
  name: word,
  level: fc.constantFrom<StateLevel>("none", "watch", "confirmed", "no_reading"),
  bin: fc.integer({ min: 1_700_000_000, max: 1_900_000_000 }),
  probability: fc.option(fact("probability"), { nil: null }),
  kind: fc.option(kind, { nil: null }),
  darkShare: fc.option(fact("share"), { nil: null }),
  darkShareInterval: fc.option(
    fc.record({ lower: fc.option(fact("share"), { nil: null }), upper: fact("share") }),
    { nil: null },
  ),
  since: fc.option(fc.integer({ min: 1_700_000_000, max: 1_900_000_000 }), { nil: null }),
  recovering: fc.boolean(),
  supportingBlocks: fc.array(word, { maxLength: 15 }),
  missingWitnesses: fc.array(word, { maxLength: 15 }),
  note: fc.option(text, { nil: null }),
  line: fc.option(text, { nil: null }),
  lineShort: fc.option(text, { nil: null }),
});

// The grid part of a zone: no feed, or a feed with or without its generation by source.
const megawatts = fact("megawatts", -500, 90_000);
const mix = fc.record({
  sources: fc.array(fc.record({ name: word, power: megawatts }), { maxLength: 20 }),
  total: megawatts,
});
const grid: fc.Arbitrary<GridZone | NoGridFeed | null> = fc.oneof(
  fc.constant(null),
  fc.record({ operatorFeed: fc.constant(false as const), note: text }),
  fc.record({
    operatorFeed: fc.constant(true as const),
    family: fc.constant("grid"),
    demand: megawatts,
    reference: fc.option(megawatts, { nil: null }),
    baseline: fc.constant(null),
    ratio: fc.constant(null),
    series: fc.constant([]),
    generation: fc.option(mix, { nil: null }),
  }),
);

export const stateArb: fc.Arbitrary<StateFile> = fc
  .uniqueArray(fc.stringMatching(/^[A-Z]{2}$/), { minLength: 1, maxLength: 30 })
  .chain((codes) =>
    fc
      .tuple(
        fc.array(zone, { minLength: codes.length, maxLength: codes.length }),
        text,
        fc.array(word, { maxLength: 8 }),
        fc.array(grid, { minLength: codes.length, maxLength: codes.length }),
      )
      .map(([zs, name, credits, grids]) => ({
        reading: {
          generatedAt: "2026-12-03T10:03:00Z",
          window: { start: 1_796_271_000, end: 1_796_299_800, binSeconds: 300 },
          staleAfterSeconds: 2700,
          zonesWatched: codes.length,
          zonesByLevel: { none: 0, watch: 0, confirmed: 0 },
          zonesNoReading: 0,
        },
        zones: Object.fromEntries(codes.map((c, i) => [c, zs[i] as StateZone])),
        grid: Object.fromEntries(
          codes.flatMap((c, i) => (grids[i] == null ? [] : [[c, grids[i]] as const])),
        ),
        devices: {},
        sources: Object.fromEntries(
          credits.map((c, i) => [
            `s${String(i)}`,
            { lastObservationAt: null, answered: true, creditLine: c, note: name },
          ]),
        ),
      })),
  );
