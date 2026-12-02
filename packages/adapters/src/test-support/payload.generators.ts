/**
 * Fast-check generators of valid payload texts for the seven field-witness
 * parsers, used by the Property 4 robustness test. Each generator yields the
 * text(s) a parser reads. Ids and zones come from small sets, so duplicates,
 * unknown ids and zone conflicts occur often and the skip paths are exercised.
 * No network, file system or clock access.
 */

import fc from "fast-check";

const ZONES = ["ES", "PT", "FR"] as const;
const REGIONS = ["ES-CN", "ES-IB", "ES-MD", "PT-11"] as const;

const epochArb = fc.integer({ min: 1_700_000_000, max: 1_800_000_000 });
const zoneArb = fc.constantFrom(...ZONES);
const regionArb = fc.option(fc.constantFrom(...REGIONS), { nil: null });
const coordArb = fc.double({ min: -80, max: 80, noNaN: true });
const nullableNumberArb = fc.option(fc.double({ min: 0, max: 60_000, noNaN: true }), {
  nil: null,
});

/** A wall-clock UTC text such as `2025-04-28 10:30:00`. */
const utcTextArb = epochArb.map((s) =>
  new Date(s * 1000).toISOString().slice(0, 19).replace("T", " "),
);

const callSignArb = fc
  .tuple(
    fc.constantFrom("EA", "CT", "F", "ea", "ct"),
    fc.integer({ min: 0, max: 9 }),
    fc.constantFrom("ABC", "XYZ", "qrp", "DX"),
    fc.constantFrom("", " ", "  "),
  )
  .map(([a, d, s, pad]) => `${pad}${a}${d}${s}${pad}`);

const locatorArb = fc
  .tuple(
    fc.constantFrom("I", "J", "K"),
    fc.constantFrom("L", "M", "N"),
    fc.integer({ min: 0, max: 9 }),
    fc.integer({ min: 0, max: 9 }),
  )
  .map(([a, b, c, d]) => `${a}${b}${c}${d}`);

/** `[sensorsText, reportsText]` for `parseSensorArchive`. */
export const sensorArchiveTextsArb: fc.Arbitrary<readonly [string, string]> = fc
  .tuple(
    fc.array(
      fc.record({
        sensor_id: fc.integer({ min: 1, max: 12 }),
        location: fc.integer({ min: 1, max: 6 }),
        lat: coordArb,
        lon: coordArb,
        country: zoneArb,
        region: regionArb,
      }),
      { maxLength: 12 },
    ),
    fc.array(
      fc.record({
        sensor_id: fc.integer({ min: 1, max: 14 }),
        timestamp: epochArb,
      }),
      { maxLength: 12 },
    ),
  )
  .map(([sensors, reports]) => [JSON.stringify(sensors), JSON.stringify(reports)] as const);

/** The one text read by `parseSensorLive`. */
export const sensorLiveTextArb: fc.Arbitrary<string> = fc
  .array(
    fc.record({
      location: fc.record({ id: fc.integer({ min: 1, max: 6 }), country: zoneArb }),
      timestamp: utcTextArb,
    }),
    { maxLength: 10 },
  )
  .map((rows) => JSON.stringify(rows));

/** `[receiversText, reportsText]` for `parseWsprArchive`. */
export const wsprArchiveTextsArb: fc.Arbitrary<readonly [string, string]> = fc
  .tuple(
    fc.array(
      fc.record({
        rx: callSignArb,
        loc: locatorArb,
        country: zoneArb,
        region: regionArb,
      }),
      { maxLength: 10 },
    ),
    fc.array(
      fc.record({
        rx: callSignArb,
        timestamp: epochArb,
        spots: fc.integer({ min: 1, max: 50 }),
      }),
      { maxLength: 10 },
    ),
  )
  .map(([receivers, reports]) => [JSON.stringify(receivers), JSON.stringify(reports)] as const);

/** The one text read by `parseWsprLive`. */
export const wsprLiveTextArb: fc.Arbitrary<string> = fc
  .array(
    fc.tuple(
      epochArb,
      callSignArb,
      locatorArb,
      fc.oneof(fc.integer({ min: 1, max: 99 }), fc.integer({ min: 1, max: 99 }).map(String)),
    ),
    { maxLength: 10 },
  )
  .map((rows) =>
    JSON.stringify({
      meta: [
        { name: "t", type: "UInt32" },
        { name: "rx_sign", type: "String" },
        { name: "loc", type: "String" },
        { name: "n", type: "UInt64" },
      ],
      data: rows,
      rows: rows.length,
    }),
  );

/** `unix_seconds` strictly increasing, with a constant or a varying step. */
const timesArb = fc
  .tuple(epochArb, fc.array(fc.integer({ min: 1, max: 900 }), { minLength: 1, maxLength: 8 }))
  .map(([start, steps]) => {
    const out = [start];
    for (const step of steps) out.push((out[out.length - 1] ?? start) + step);
    return out;
  });

/** The one text read by `parsePublicPower`. */
export const publicPowerTextArb: fc.Arbitrary<string> = timesArb.chain((times) =>
  fc
    .array(
      fc.record({
        name: fc.constantFrom("Load", "Solar", "Wind onshore", "Nuclear"),
        data: fc.array(nullableNumberArb, { minLength: times.length, maxLength: times.length }),
      }),
      { maxLength: 4 },
    )
    .map((production_types) => JSON.stringify({ unix_seconds: times, production_types })),
);

/** The one text read by `parseFrequency`. */
export const frequencyTextArb: fc.Arbitrary<string> = timesArb.chain((times) =>
  fc
    .array(fc.option(fc.double({ min: 49, max: 51, noNaN: true }), { nil: null }), {
      minLength: times.length,
      maxLength: times.length,
    })
    .map((data) => JSON.stringify({ unix_seconds: times, data })),
);

/** The one text read by `parseDemand`. */
export const demandTextArb: fc.Arbitrary<string> = fc
  .tuple(
    fc.constantFrom(
      "2025-04-28T12:00:00+02:00",
      "2025-04-28T10:00:00Z",
      "2025-04-28T09:15:30-01:00",
    ),
    epochArb,
    fc.array(
      fc.record(
        {
          real: nullableNumberArb,
          forecast: nullableNumberArb,
          scheduled: nullableNumberArb,
        },
        { requiredKeys: [] },
      ),
      { maxLength: 8 },
    ),
  )
  .map(([lastUpdate, start, rows]) =>
    JSON.stringify({
      lastUpdate,
      values: rows.map((row, i) => ({ timestamp: start + i * 300, ...row })),
    }),
  );
