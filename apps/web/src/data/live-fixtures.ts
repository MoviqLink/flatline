// TEST SUPPORT. A valid live state file and a valid live bundle, written by hand.
export const GENERATED = "2026-12-03T10:03:00Z";
export const T0 = Date.parse(GENERATED) / 1000;

const fact = {
  value: 0.5,
  unit: "share",
  sourceId: ["ripe-atlas"],
  observedAt: 1,
  retrievedAt: 2,
  certainty: "inferred",
};
export const state = {
  reading: {
    generatedAt: GENERATED,
    window: { start: 0, end: 300, binSeconds: 300 },
    staleAfterSeconds: 2700,
    zonesWatched: 1,
    zonesByLevel: { none: 1, watch: 0, confirmed: 0 },
    zonesNoReading: 0,
  },
  zones: {
    ES: {
      name: "Spain",
      level: "none",
      bin: 1,
      probability: fact,
      kind: null,
      darkShare: fact,
      darkShareInterval: null,
      since: null,
      recovering: false,
      supportingBlocks: [],
      missingWitnesses: [],
      note: null,
      line: null,
      lineShort: null,
    },
  },
  grid: {},
  devices: {},
  sources: {},
};
export const bundle = {
  id: "live",
  kind: "live",
  name: "Live reading, 2026-12-03 10:00 UTC",
  generatedAt: GENERATED,
  zones: ["ES"],
  zoneTimeZones: { ES: "Europe/Madrid" },
  timeZone: "UTC",
  bins: [300],
  results: { ES: { "300": {} } },
  hindsight: { ES: { "300": {} } },
  series: {},
  beaconCells: {},
  familyCounts: {},
  creditLines: [],
  verifiedAccount: {
    verdict: "no-precise-source",
    sourceGrade: null,
    sourceUrl: null,
    quote: null,
    localTime: null,
    verifiedOnsetUtc: null,
    assumedOnsetUtc: GENERATED,
  },
  missingWitnesses: [],
};
