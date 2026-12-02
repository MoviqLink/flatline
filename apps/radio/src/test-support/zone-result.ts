import type { Fact, ZoneResult } from "@flatline/engine";

/** A Fact with the given value. The other members are placeholders no line reads. */
export function fact(value: number, unit: Fact["unit"] = "share"): Fact {
  return {
    value,
    unit,
    sourceId: ["fixture-source"],
    observedAt: 0,
    retrievedAt: 0,
    certainty: "inferred",
  };
}

/**
 * A complete, valid ZoneResult for tests: Spain, confirmed electrical, open since `openedAt`,
 * probability 0.93, dark share 0.15 (0.11 to 0.19). Override what a test changes.
 */
export function makeResult(bin: number, over: Partial<ZoneResult> = {}): ZoneResult {
  const base: ZoneResult = {
    zone: "ES",
    bin,
    pOutage: fact(0.93, "probability"),
    level: "confirmed",
    alert: true,
    episode: { open: true, openedAt: bin - 900, recovering: false },
    kind: "electrical",
    kindLabel: "Power outage",
    fusedDarkShare: fact(0.15),
    fusedDarkShareInterval: {
      lower: fact(0.11),
      upper: fact(0.19),
      intervalWidened: false,
      fullRangeNoBetaFit: false,
    },
    familyDarkShares: {},
    magnitude: null,
    magnitudeInterval: null,
    magnitudeCalibration: null,
    magnitudeMissingReason: null,
    attribution: {
      kind: "electrical",
      statistic: 0,
      lowerThreshold: 0,
      upperThreshold: 0,
      decidedAt: null,
      attributionCalibration: "uncalibrated",
    },
    provisional: false,
    hindsight: false,
    baselines: {},
    witnesses: {
      used: [],
      stale: [],
      unreachable: [],
      noBaseline: [],
      baselineTooShort: [],
      noSpread: [],
      routesStatus: "no_data",
    },
    note: null,
    disagreements: [],
    creditLines: [],
    supportingFamilies: [],
    supportingBlocks: ["block-a", "block-b", "block-c"],
  };
  return { ...base, ...over };
}
