import fc from "fast-check";

/**
 * Generators for the heartbeat adapters (`sensor-community` and `wspr`).
 * They mix region and country zones, repeated ids, zone conflicts, unknown
 * devices and a few malformed rows, so that the skip paths are exercised too.
 */

/** An input list and one permutation of it. */
export interface Permuted<T> {
  original: T[];
  permuted: T[];
}

/** A list from `item` together with a random reordering of the same elements. */
export function permutedArb<T>(
  item: fc.Arbitrary<T>,
  maxLength: number,
): fc.Arbitrary<Permuted<T>> {
  return fc
    .array(item, { maxLength })
    .chain((original) =>
      fc
        .shuffledSubarray(original, { minLength: original.length, maxLength: original.length })
        .map((permuted) => ({ original, permuted })),
    );
}

const zoneFieldsArb = fc.record(
  {
    country: fc.oneof(
      fc.constantFrom("ES", "PT", "FR", "es", "pt", "XX"),
      fc.constantFrom("", "E", "ESP", "e1", null),
    ),
    region: fc.oneof(
      fc.constantFrom("ES-CN", "ES-IB", "PT-11", "FR-IDF"),
      fc.constantFrom("es-cn", "ES", "ES-", "ES-ABCD", null),
    ),
  },
  { requiredKeys: [] },
);

/** Sensor.Community sensor record. Small id ranges force duplicates and shared locations. */
const sensorRecordArb = fc
  .record({
    sensor_id: fc.integer({ min: 1, max: 12 }),
    location: fc.integer({ min: 100, max: 105 }),
    lat: fc.oneof(fc.double({ min: -90, max: 90, noNaN: true }), fc.constant(null)),
    lon: fc.oneof(fc.double({ min: -180, max: 180, noNaN: true }), fc.constant(null)),
  })
  .chain((base) => zoneFieldsArb.map((zone) => ({ ...base, ...zone })));

const sensorRowArb = fc.oneof(
  { weight: 12, arbitrary: sensorRecordArb },
  { weight: 1, arbitrary: fc.constantFrom<unknown>(null, 3, "x", { sensor_id: "a" }) },
);

const sensorReportArb = fc.oneof(
  {
    weight: 12,
    arbitrary: fc.record({
      sensor_id: fc.integer({ min: 1, max: 15 }),
      timestamp: fc.integer({ min: 1_700_000_000, max: 1_700_003_600 }),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.constantFrom<unknown>({ sensor_id: 1 }, { sensor_id: 2, timestamp: 1.5 }, null),
  },
);

/** Sensor archive: a sensors list and a permuted reports list. */
export const sensorArchiveArb = fc
  .tuple(fc.array(sensorRowArb, { maxLength: 20 }), permutedArb<unknown>(sensorReportArb, 40))
  .map(([sensors, reports]) => ({ sensors, reports }));

const CALL_SIGNS = ["EA1ABC", "EA2XYZ", "CT1AAA", "F4ZZZ", "G0TEST"] as const;

/** A call sign as published: any case, with optional blanks around it. */
const rxArb = fc
  .tuple(fc.constantFrom(...CALL_SIGNS), fc.boolean(), fc.constantFrom("", " ", "\t"))
  .map(([sign, lower, pad]) => `${pad}${lower ? sign.toLowerCase() : sign}${pad}`);

const wsprReceiverArb = fc.oneof(
  {
    weight: 12,
    arbitrary: fc
      .record({
        rx: rxArb,
        loc: fc.oneof(fc.constantFrom("IN80", "IM98", "IN52", "in80"), fc.constant(null)),
      })
      .chain((base) => zoneFieldsArb.map((zone) => ({ ...base, ...zone }))),
  },
  {
    weight: 1,
    arbitrary: fc.constantFrom<unknown>(null, { rx: "" }, { rx: 5 }, { rx: "A", loc: "TOOLONG" }),
  },
);

const wsprReportArb = fc.oneof(
  {
    weight: 12,
    arbitrary: fc.record(
      {
        rx: fc.oneof(rxArb, fc.constantFrom("NOBODY", "")),
        timestamp: fc.integer({ min: 1_700_000_000, max: 1_700_003_600 }),
        spots: fc.oneof(fc.integer({ min: 1, max: 9 }), fc.constant(null)),
      },
      { requiredKeys: ["rx", "timestamp"] },
    ),
  },
  {
    weight: 1,
    arbitrary: fc.constantFrom<unknown>({ rx: "EA1ABC" }, { rx: "EA1ABC", timestamp: "x" }, null),
  },
);

/** WSPR archive: a receivers list and a permuted reports list. */
export const wsprArchiveArb = fc
  .tuple(fc.array(wsprReceiverArb, { maxLength: 15 }), permutedArb<unknown>(wsprReportArb, 40))
  .map(([receivers, reports]) => ({ receivers, reports }));
