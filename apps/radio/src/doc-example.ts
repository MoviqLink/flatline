/**
 * The example result behind every worked line of docs/RADIO.md. It is an invented result for a
 * zone that exists only in this document. Every line shown is produced by the encoder from it.
 */
import { answerQuery, encodeLine } from "@flatline/compact";
import type { Lookup, Origin, Size } from "@flatline/compact";
import type { Fact, ZoneResult } from "@flatline/engine";

const BIN = Date.UTC(2025, 3, 28, 10, 35) / 1000;
const OPENED = Date.UTC(2025, 3, 28, 10, 20) / 1000;

const fact = (value: number, unit: Fact["unit"] = "share"): Fact => ({
  value,
  unit,
  sourceId: ["example"],
  observedAt: BIN,
  retrievedAt: BIN,
  certainty: "inferred",
});

/** Confirmed electrical, open since 10:20, three blocks, 0.93, dark share 0.15 (0.11 to 0.19). */
export function exampleResult(over: Partial<ZoneResult> = {}): ZoneResult {
  const base: ZoneResult = {
    zone: "ES",
    bin: BIN,
    pOutage: fact(0.93, "probability"),
    level: "confirmed",
    alert: true,
    episode: { open: true, openedAt: OPENED, recovering: false },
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

/** The same zone two hours later, recovering, dark share 0.07 (0.04 to 0.10). */
export function recoveringResult(): ZoneResult {
  const base = exampleResult();
  return exampleResult({
    bin: BIN + 7200,
    pOutage: fact(0.64, "probability"),
    episode: { open: true, openedAt: OPENED, recovering: true },
    fusedDarkShare: fact(0.07),
    fusedDarkShareInterval: { ...base.fusedDarkShareInterval, lower: fact(0.04), upper: fact(0.1) },
  });
}

/** The line the encoder writes. A refusal is a bug of the document, so it throws. */
export function lineOf(result: ZoneResult, size: Size, origin: Origin): string {
  const e = encodeLine(result, size, { origin });
  if (!e.ok) throw new Error(`example cannot be encoded: ${e.reason}`);
  return e.line;
}

/** A placeholder, not a real credit line: real ones come from the source list at run time. */
export const EXAMPLE_CREDIT = "Example credit line. The gateway sends the real ones as written.";

/** A lookup with the one example zone, so that the query replies shown are the real ones. */
export const EXAMPLE_LOOKUP: Lookup = {
  resultFor: (zone) => (zone === "ES" ? { result: exampleResult(), origin: "live" } : null),
  openZones: () => ["ES"],
  creditLinesFor: (zone) => (zone === "ES" ? [EXAMPLE_CREDIT] : []),
};

/** The reply lines of one typed query, joined for display. */
export const replyTo = (query: string): string => answerQuery(query, EXAMPLE_LOOKUP).join("\n");
