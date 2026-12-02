/**
 * Shared fast-check generators for the adapter property tests.
 *
 * They build valid raw payloads (the shapes of the recorded sources), so a
 * property can derive invalid input by cutting or mutating them. Pure: no
 * network, no file system and no clock.
 */

import fc from "fast-check";

/** A zone code as the sources publish it: two upper-case letters. */
export const zoneArb: fc.Arbitrary<string> = fc
  .tuple(
    fc.constantFrom(..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"),
    fc.constantFrom(..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"),
  )
  .map(([a, b]) => `${a}${b}`);

/** A small set of zones, so that probes and events share zones often. */
export const smallZoneArb: fc.Arbitrary<string> = fc.constantFrom("ES", "PT", "FR", "AR", "ZA");

/** UTC epoch seconds in a plausible range. */
export const epochSecondsArb: fc.Arbitrary<number> = fc.integer({
  min: 1_600_000_000,
  max: 1_800_000_000,
});

/** A network number, or null when the source did not publish one. */
export const networkArb: fc.Arbitrary<number | null> = fc.option(
  fc.integer({ min: 1, max: 400_000 }),
  { nil: null },
);

// ---------------------------------------------------------------- ripe-atlas

export interface RawProbeShape {
  id: number;
  country_code: string | null;
  asn_v4: number | null;
  status_name: string;
  is_anchor: boolean;
  latitude: number | null;
  longitude: number | null;
}

export interface RawConnectionShape {
  timestamp: number;
  prb_id: number;
  event: string;
  asn: number | null;
}

export const probeArb: fc.Arbitrary<RawProbeShape> = fc.record({
  id: fc.integer({ min: 1, max: 60 }),
  country_code: fc.option(smallZoneArb, { nil: null }),
  asn_v4: networkArb,
  status_name: fc.constantFrom("Connected", "Disconnected", "Abandoned"),
  is_anchor: fc.boolean(),
  latitude: fc.option(fc.double({ min: -90, max: 90, noNaN: true }), { nil: null }),
  longitude: fc.option(fc.double({ min: -180, max: 180, noNaN: true }), { nil: null }),
});

export interface RawProbeArchiveShape {
  meta: { total_count: number };
  objects: RawProbeShape[];
}

/** A valid probe archive. Ids may repeat, so duplicates are exercised. */
export const probeArchiveArb: fc.Arbitrary<RawProbeArchiveShape> = fc
  .array(probeArb, { maxLength: 25 })
  .map((objects) => ({ meta: { total_count: objects.length }, objects }));

/** A valid connection record. `event` is sometimes an unknown value. */
export const connectionRecordArb: fc.Arbitrary<RawConnectionShape> = fc.record({
  timestamp: epochSecondsArb,
  prb_id: fc.integer({ min: 1, max: 70 }),
  event: fc.constantFrom("connect", "disconnect", "disconnect", "other"),
  asn: networkArb,
});

/** A valid connection log: a bare array of records. */
export const connectionLogArb: fc.Arbitrary<RawConnectionShape[]> = fc.array(connectionRecordArb, {
  maxLength: 30,
});

// ---------------------------------------------------------------------- ioda

export interface RawIodaSeriesShape {
  datasource: string;
  from: number;
  until: number;
  step: number;
  values: (number | null)[];
}

export const iodaDatasourceArb: fc.Arbitrary<string> = fc.constantFrom(
  "ping-slash24",
  "bgp",
  "merit-nt",
  "gtr",
  "gtr-norm",
  "mozilla",
);

export const iodaSeriesArb: fc.Arbitrary<RawIodaSeriesShape> = fc
  .record({
    datasource: iodaDatasourceArb,
    from: epochSecondsArb,
    step: fc.constantFrom(300, 600, 1800),
    values: fc.array(fc.option(fc.integer({ min: 0, max: 100_000 }), { nil: null }), {
      maxLength: 20,
    }),
  })
  .map((s) => ({ ...s, until: s.from + s.step * s.values.length }));

export interface RawIodaResponseShape {
  type: string;
  error: null;
  data: (RawIodaSeriesShape | RawIodaSeriesShape[])[];
}

/** A valid IODA response: series or lists of series in `data`, no error. */
export const iodaResponseArb: fc.Arbitrary<RawIodaResponseShape> = fc
  .array(fc.oneof(iodaSeriesArb, fc.array(iodaSeriesArb, { maxLength: 3 })), { maxLength: 5 })
  .map((data) => ({ type: "signals", error: null, data }));

// ------------------------------------------------------------------ ripestat

export interface RawRipestatItemShape {
  timeline: { starttime: string; endtime: string }[];
  v4_prefixes_ris: number;
  v6_prefixes_ris: number;
  asns_ris: number;
}

const counterArb: fc.Arbitrary<number> = fc.oneof(
  fc.integer({ min: 0, max: 1_000_000 }),
  fc.constant(-1),
);

/** ISO 8601 date-time from epoch seconds. No clock is read. */
export function isoFromEpoch(seconds: number): string {
  return new Date(seconds * 1000).toISOString();
}

export const ripestatItemArb: fc.Arbitrary<RawRipestatItemShape> = fc
  .record({
    t: epochSecondsArb,
    v4_prefixes_ris: counterArb,
    v6_prefixes_ris: counterArb,
    asns_ris: counterArb,
  })
  .map(({ t, ...counters }) => ({
    timeline: [{ starttime: isoFromEpoch(t), endtime: isoFromEpoch(t + 300) }],
    ...counters,
  }));

export interface RawRipestatResponseShape {
  status: "ok";
  data: { stats: RawRipestatItemShape[] };
}

/** A valid RIPEstat response. Items are in arbitrary time order. */
export const ripestatResponseArb: fc.Arbitrary<RawRipestatResponseShape> = fc
  .array(ripestatItemArb, { maxLength: 15 })
  .map((stats) => ({ status: "ok" as const, data: { stats } }));

// ------------------------------------------------------------------- helpers

/** Every prefix of `text`, from the empty string to the whole text. */
export function prefixesOf(text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i <= text.length; i += 1) out.push(text.slice(0, i));
  return out;
}
