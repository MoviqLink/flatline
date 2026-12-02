// TEST DATA. Hand-written helpers for the Test_Bundle of the observatory map. Never shipped:
// no application module imports `test-support`, so Vite does not bundle it.
// Source figures: reference/iberia-witnesses.json, reference/events.json,
// reference/onsets-verified.json, reference/zone-time-zones.json (read-only).
import type { Bin, Certainty, Fact, IntervalFact, Unit, ZoneResult } from "@flatline/engine";

/** assumedOnsetUtc of the Iberian event, 2025-04-28T10:33:00Z, in epoch seconds. */
export const ONSET_UTC = 1745836380;
/** Twelve bins of five minutes. The first starts at 10:00 UTC, the onset sits in the seventh. */
export const FIRST_BIN: Bin = 1745834400;
export const BIN_SECONDS = 300;
export const BIN_COUNT = 12;
export const BINS: readonly Bin[] = Array.from(
  { length: BIN_COUNT },
  (_, i) => FIRST_BIN + i * BIN_SECONDS,
);
/** Fixed retrieval time (2025-12-02T11:13:03Z), the last update of the reference analysis. */
export const RETRIEVED_AT = 1764673983;

export const CREDIT_SENSOR = "Data: Sensor.Community (DbCL 1.0 / ODbL)";
export const CREDIT_WSPR = "Data: wspr.live, from WSPRnet reports";
export const CREDIT_REE = "Source: Red Eléctrica de España. Last updated 2025-12-02";

export function fact(
  value: number,
  unit: Unit,
  bin: Bin,
  certainty: Certainty,
  sourceId: readonly string[],
): Fact {
  return {
    value,
    unit,
    sourceId: [...sourceId].sort(),
    observedAt: bin,
    retrievedAt: RETRIEVED_AT,
    certainty,
  };
}

export function inferred(value: number, unit: Unit, bin: Bin): Fact {
  return fact(value, unit, bin, "inferred", ["ree", "sensor-community", "wspr"]);
}

export function interval(centre: number, bin: Bin, half = 0.04): IntervalFact {
  return {
    lower: inferred(Math.max(0, +(centre - half).toFixed(3)), "share", bin),
    upper: inferred(Math.min(1, +(centre + half).toFixed(3)), "share", bin),
    intervalWidened: false,
    fullRangeNoBetaFit: false,
  };
}

export type ResultSpec = Pick<ZoneResult, "zone" | "bin" | "level" | "kind" | "kindLabel"> & {
  readonly p: number;
  readonly dark: number;
  readonly used: readonly string[];
  readonly stale?: readonly string[];
  readonly routes?: ZoneResult["witnesses"]["routesStatus"];
  readonly note?: ZoneResult["note"];
  readonly disagreements?: ZoneResult["disagreements"];
  readonly provisional?: boolean;
  readonly hindsight?: boolean;
  readonly decidedAt?: Bin | null;
  readonly openedAt?: Bin | null;
  readonly credits?: readonly string[];
};

/** Builds one ZoneResult with the engine's own type, so a drift in that type fails `tsc`. */
export function makeResult(s: ResultSpec): ZoneResult {
  const bin = s.bin;
  const open = s.openedAt !== undefined && s.openedAt !== null;
  const dark = inferred(s.dark, "share", bin);
  const families: ZoneResult["familyDarkShares"] = Object.fromEntries(
    s.used.map((f) => [f, { mean: dark, interval: interval(s.dark, bin) }]),
  );
  return {
    zone: s.zone,
    bin,
    pOutage: inferred(s.p, "probability", bin),
    level: s.level,
    alert: s.level === "confirmed",
    episode: { open, openedAt: s.openedAt ?? null, recovering: false },
    kind: s.kind,
    kindLabel: s.kindLabel,
    fusedDarkShare: dark,
    fusedDarkShareInterval: interval(s.dark, bin),
    familyDarkShares: families,
    magnitude: null,
    magnitudeInterval: null,
    magnitudeCalibration: null,
    magnitudeMissingReason: s.level === "none" ? null : "population_missing",
    attribution: {
      kind: s.kind ?? "undetermined",
      statistic: 0,
      lowerThreshold: -2.2,
      upperThreshold: 2.2,
      decidedAt: s.decidedAt ?? null,
      attributionCalibration: "uncalibrated",
    },
    provisional: s.provisional ?? false,
    hindsight: s.hindsight ?? false,
    baselines: Object.fromEntries(s.used.map((f) => [f, { kind: "same_day", weeks: 0 }])),
    witnesses: {
      used: s.used,
      stale: s.stale ?? [],
      unreachable: [],
      noBaseline: [],
      baselineTooShort: [],
      noSpread: [],
      routesStatus: s.routes ?? "no_data",
    },
    note: s.note ?? null,
    disagreements: s.disagreements ?? [],
    creditLines: s.credits ?? [],
    supportingFamilies: s.level === "none" ? [] : s.used,
    supportingBlocks: s.level === "none" ? [] : s.used,
  };
}
