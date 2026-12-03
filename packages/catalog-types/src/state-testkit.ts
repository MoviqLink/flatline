// TEST SUPPORT. A small valid live bundle and a small valid state file, built by hand.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Loose = Record<string, any>;

const fact = (value: number, unit: string): Loose => ({
  value,
  unit,
  sourceId: ["ripe-atlas"],
  observedAt: 1200,
  retrievedAt: 1500,
  certainty: "inferred",
});

export function liveBundle(): Loose {
  return {
    id: "live",
    kind: "live",
    name: "Live reading, 2026-12-03 10:00 UTC",
    generatedAt: "2026-12-03T10:03:00Z",
    zones: ["ES"],
    zoneTimeZones: { ES: "Europe/Madrid" },
    timeZone: "Europe/Madrid",
    bins: [1200, 1500],
    results: { ES: { "1200": { level: "none" } } },
    hindsight: { ES: { "1200": { level: "none" } } },
    series: {},
    beaconCells: {},
    familyCounts: {},
    creditLines: ["Data: RIPE Atlas (RIPE NCC)"],
    verifiedAccount: {
      verdict: "no-precise-source",
      sourceGrade: null,
      sourceUrl: null,
      quote: null,
      localTime: null,
      verifiedOnsetUtc: null,
      assumedOnsetUtc: "2026-12-03T10:00:00Z",
    },
    missingWitnesses: [],
  };
}

export function stateFile(): Loose {
  return {
    reading: {
      generatedAt: "2026-12-03T10:03:00Z",
      window: { start: 0, end: 28800, binSeconds: 300 },
      staleAfterSeconds: 2700,
      zonesWatched: 1,
      zonesByLevel: { none: 1, watch: 0, confirmed: 0 },
      zonesNoReading: 0,
    },
    zones: {
      ES: {
        name: "Spain",
        level: "none",
        bin: 1200,
        probability: fact(0.01, "probability"),
        kind: null,
        darkShare: fact(0.02, "share"),
        darkShareInterval: { lower: null, upper: fact(0.05, "share") },
        since: null,
        recovering: false,
        supportingBlocks: [],
        missingWitnesses: [],
        note: null,
        line: null,
        lineShort: null,
      },
    },
    grid: { ES: { operatorFeed: false, note: "No operator feed." } },
    devices: {
      "ripe-atlas-probes": {
        label: "Internet probes",
        worldwide: { reported: fact(9, "count"), expected: fact(10, "count") },
        byZone: {},
        shareByZone: {},
        note: null,
      },
    },
    sources: {
      "ripe-atlas": { lastObservationAt: 1200, answered: true, creditLine: "c", note: null },
    },
  };
}
