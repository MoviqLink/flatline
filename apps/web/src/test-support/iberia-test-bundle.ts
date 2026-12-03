// TEST DATA. Hand-written Test_Bundle of the observatory map, never shipped.
// Built by hand from: reference/iberia-witnesses.json (device counts, silent shares, grid
// figures), reference/events.json and reference/onsets-verified.json (onset and verified
// account), reference/zone-time-zones.json (ES Europe/Madrid, PT Europe/Lisbon). Those files are
// read-only. No application module imports this file.
import type {
  BeaconCell,
  FamilyCounterBin,
  ReplayBundle,
  VerifiedAccount,
  WitnessSeries,
  WitnessSeriesPoint,
} from "@flatline/catalog-types";
import type { Bin, ZoneResult } from "@flatline/engine";
import {
  BINS,
  CREDIT_REE,
  CREDIT_SENSOR,
  CREDIT_WSPR,
  fact,
  RETRIEVED_AT,
} from "./test-bundle-facts.js";
import { RESULT_BUILDERS, ZONE_ORDER } from "./test-bundle-zones.js";

const ZONES = [...ZONE_ORDER];

// Read from reference/zone-time-zones.json. The regions and XZ take their country's zone.
const ZONE_TIME_ZONES: Readonly<Record<string, string>> = {
  ES: "Europe/Madrid",
  PT: "Europe/Lisbon",
  FR: "Europe/Paris",
  "ES-CN": "Europe/Madrid",
  "ES-IB": "Europe/Madrid",
  XZ: "Europe/Madrid",
};

function resultsFor(hindsight: boolean): ReplayBundle["results"] {
  const out: Record<string, Record<string, ZoneResult>> = {};
  for (const zone of ZONES) {
    const build = RESULT_BUILDERS[zone] as (i: number, h?: boolean) => ZoneResult;
    out[zone] = Object.fromEntries(BINS.map((b, i) => [String(b), build(i, hindsight)]));
  }
  return out;
}

function pts(values: readonly (number | null)[]): WitnessSeriesPoint[] {
  return values.map((value, i) => ({ t: BINS[i] as Bin, value }));
}

const LAST_BIN = BINS[BINS.length - 1] as Bin;
const SERIES_BASE = { observedAt: LAST_BIN, retrievedAt: RETRIEVED_AT } as const;

/** Grid demand of ES, MW. 27576 is `medianBefore`, 1769 is `minAfter` (Red Eléctrica, real). */
const ES_DEMAND = [27576, 27576, 27576, 27576, 27576, 27576, 1769, 1769, 1769, 1769, 1769, 1769];
/** Silent share of ES sensor locations: 0 before, 0.885 after the onset bin. */
const ES_SENSOR = [0, 0, 0, 0, 0, 0, 0.4, 0.8, 0.885, 0.885, 0.885, 0.885];
/** Silent share of PT radio receivers. One value was not published: null, never zero. */
const PT_RADIO = [0, 0, 0, 0, 0, 0, 0.33, 0.67, 1, 1, null, 1];
const FR_RADIO = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5];

const SERIES: ReplayBundle["series"] = {
  ES: [
    {
      family: "grid",
      unit: "megawatts",
      points: pts(ES_DEMAND),
      rawPoints: null, // the one Family with no raw series
      sourceId: ["ree"],
      ...SERIES_BASE,
      certainty: "official",
      creditLine: CREDIT_REE,
      ownerUrl: "https://www.ree.es",
    },
    {
      family: "citizen-sensors",
      unit: "share",
      points: pts(ES_SENSOR),
      rawPoints: pts(ES_SENSOR),
      sourceId: ["sensor-community"],
      ...SERIES_BASE,
      certainty: "measured",
      creditLine: CREDIT_SENSOR,
      ownerUrl: "https://sensor.community",
    },
  ],
  PT: [
    {
      family: "radio",
      unit: "share",
      points: pts(PT_RADIO),
      rawPoints: pts(PT_RADIO),
      sourceId: ["wspr"],
      ...SERIES_BASE,
      certainty: "measured",
      creditLine: CREDIT_WSPR,
      ownerUrl: "https://wspr.live",
    },
  ],
  FR: [
    {
      family: "radio",
      unit: "share",
      points: pts(FR_RADIO),
      rawPoints: pts(FR_RADIO),
      sourceId: ["wspr"],
      ...SERIES_BASE,
      certainty: "measured",
      creditLine: CREDIT_WSPR,
      ownerUrl: "https://wspr.live",
    },
  ],
  "ES-CN": [],
  "ES-IB": [],
  XZ: [],
} satisfies Record<string, readonly WitnessSeries[]>;

/** Cells are 100 km or larger and carry a centre, never a device position. */
function cellsAt(index: number): BeaconCell[] {
  const after = index >= 7;
  const cells: BeaconCell[] = [
    // Sensor.Community locations of ES: 26 before, 3 still reporting after the onset.
    {
      cellId: "100/0",
      family: "citizen-sensors",
      lat: 40.5,
      lon: -3.5,
      cellSizeKm: 100,
      count: after ? 3 : 26,
      zone: "ES",
    },
    // WSPR receivers of ES: 10 reporting before, 2 after.
    {
      cellId: "200/0",
      family: "radio",
      lat: 40.5,
      lon: -3.5,
      cellSizeKm: 200,
      count: after ? 2 : 10,
      zone: "ES",
    },
    // A cell that spans no single registered Zone.
    { cellId: "200/1", family: "radio", lat: 43, lon: -2, cellSizeKm: 200, count: 2, zone: null },
  ];
  // PT: 3 receivers reporting before, none after.
  if (!after) {
    cells.push({
      cellId: "100/1",
      family: "radio",
      lat: 38.5,
      lon: -9,
      cellSizeKm: 100,
      count: 3,
      zone: "PT",
    });
  }
  return cells;
}

/** Counted values: devices expected = reporting before the onset, silent = before minus after. */
function countsAt(index: number): Record<string, FamilyCounterBin> {
  const b = BINS[index] as Bin;
  const after = index >= 7;
  const count = (v: number): ReturnType<typeof fact> =>
    fact(v, "count", b, "measured", ["sensor-community"]);
  return {
    "citizen-sensors": { expected: count(26), silent: count(after ? 23 : 0) },
    radio: {
      expected: fact(10, "count", b, "measured", ["wspr"]),
      // The first bin has no `silent` Fact: null, never zero.
      silent: index === 0 ? null : fact(after ? 8 : 0, "count", b, "measured", ["wspr"]),
    },
  };
}

const ACCOUNT: VerifiedAccount = {
  verdict: "match",
  sourceGrade: "official",
  sourceUrl: "https://www.entsoe.eu/publications/blackout/28-april-2025-iberian-blackout/",
  // Literal quote of the source, from reference/onsets-verified.json.
  quote:
    "On 28 April 2025, at 12:33 CEST, the power systems of continental Spain and Portugal experienced a total blackout.",
  localTime: "2025-04-28 12:33 CEST",
  verifiedOnsetUtc: "2025-04-28T10:33Z",
  assumedOnsetUtc: "2025-04-28T10:33:00Z",
};

/** Variant of the account whose verified onset differs. The quote is invented test text. */
export const ACCOUNT_DIFFERS: VerifiedAccount = {
  verdict: "differs",
  sourceGrade: "press",
  sourceUrl: "https://example.invalid/test-data",
  quote: "Test data: the supply failed a few minutes after the assumed onset.",
  localTime: "2025-04-28 12:41 CEST",
  verifiedOnsetUtc: "2025-04-28T10:41Z",
  assumedOnsetUtc: "2025-04-28T10:33:00Z",
};

const byBin = <T>(make: (i: number) => T): Record<string, T> =>
  Object.fromEntries(BINS.map((b, i) => [String(b), make(i)]));

export const iberiaTestBundle: ReplayBundle = {
  id: "iberia-test",
  kind: "recorded",
  name: "Iberian Peninsula, 28 April 2025 (test data)",
  zones: ZONES,
  zoneTimeZones: ZONE_TIME_ZONES,
  timeZone: "Europe/Madrid",
  bins: BINS,
  results: resultsFor(false),
  hindsight: resultsFor(true),
  series: SERIES,
  beaconCells: byBin(cellsAt),
  familyCounts: byBin(countsAt),
  creditLines: [CREDIT_SENSOR, CREDIT_WSPR, CREDIT_REE],
  verifiedAccount: ACCOUNT,
  missingWitnesses: [],
};

/** The same bundle with the `differs` account. */
export const iberiaTestBundleDiffers: ReplayBundle = {
  ...iberiaTestBundle,
  id: "iberia-test-differs",
  verifiedAccount: ACCOUNT_DIFFERS,
};
