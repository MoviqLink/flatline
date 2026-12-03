// Test data for the provenance and list checks: one small bundle with Facts at three depths.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Loose = Record<string, any>;

export function fact(sourceId: readonly string[], certainty: string): Loose {
  return { value: 1, unit: "count", sourceId, observedAt: 0, retrievedAt: 0, certainty };
}

/** A valid bundle of the given kind whose every Fact matches the kind. */
export function kindBundle(kind: "recorded" | "simulation"): Loose {
  const id = kind === "recorded" ? "probes" : "simulation:probes";
  const c = kind === "recorded" ? "measured" : "inferred";
  return {
    id: "t",
    kind,
    name: kind === "recorded" ? "Iberian Peninsula, 28 April 2025" : "Simulation, Europe",
    zones: ["ES"],
    zoneTimeZones: { ES: "Europe/Madrid" },
    timeZone: "Europe/Madrid",
    bins: [0, 300],
    results: { ES: { "0": { level: "none", witnesses: [{ dark: fact([id], "inferred") }] } } },
    hindsight: { ES: {} },
    series: {
      ES: [
        {
          family: "f",
          unit: "share",
          points: [],
          rawPoints: null,
          sourceId: [id],
          observedAt: 0,
          retrievedAt: 0,
          certainty: "inferred",
          creditLine: "c",
          ownerUrl: "u",
        },
      ],
    },
    beaconCells: {},
    familyCounts: { "0": { f: { expected: fact([id], c), silent: null } } },
    creditLines: ["Credit"],
    verifiedAccount: {
      verdict: "no-precise-source",
      sourceGrade: null,
      sourceUrl: null,
      quote: null,
      localTime: null,
      verifiedOnsetUtc: null,
      assumedOnsetUtc: "2025-04-28T10:33:00Z",
    },
    missingWitnesses: [],
  };
}
