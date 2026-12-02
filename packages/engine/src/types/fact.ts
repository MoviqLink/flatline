import type { EngineResult } from "./errors.js";
import type { Bin } from "./witness.js";

export type Unit =
  | "probability"
  | "share"
  | "count"
  | "log10 person-hours"
  | "hertz"
  | "megawatts"
  | "seconds"
  | "ratio"
  // Scoreboard figures (Requirement 40.10)
  | "zone-hours"
  | "events"
  | "alarms per 1,000 zone-hours";

export type Certainty = "official" | "measured" | "inferred" | "reference";

/**
 * Every figure shown to a user or written to a generated file. Timestamps are UTC epoch seconds.
 * `sourceId` lists the ids of the contributing witnesses in ascending order.
 */
export interface Fact {
  readonly value: number;
  readonly unit: Unit;
  readonly sourceId: readonly string[];
  readonly observedAt: Bin;
  readonly retrievedAt: number;
  readonly certainty: Certainty;
}

/** Units whose value lies in 0..1. */
export function isUnitInterval(unit: Unit): boolean {
  return unit === "probability" || unit === "share";
}

/**
 * Build a Fact. Returns a typed error for a non-finite number or for a probability or share
 * outside 0..1. It never clamps: a caller whose value is a hair outside the range says so.
 * Negative zero becomes zero and `sourceId` is sorted, so the JSON round trip is the identity.
 */
export function makeFact(input: Fact): EngineResult<Fact> {
  const numbers: readonly (readonly [string, number])[] = [
    ["value", input.value],
    ["observedAt", input.observedAt],
    ["retrievedAt", input.retrievedAt],
  ];
  for (const [path, n] of numbers) {
    if (!Number.isFinite(n)) return { ok: false, error: { code: "non_finite_input", path } };
  }
  if (isUnitInterval(input.unit) && (input.value < 0 || input.value > 1)) {
    return { ok: false, error: { code: "out_of_range", path: "value", unit: input.unit } };
  }
  return {
    ok: true,
    value: {
      value: input.value + 0, // -0 + 0 is +0
      unit: input.unit,
      sourceId: [...input.sourceId].sort(),
      observedAt: input.observedAt + 0,
      retrievedAt: input.retrievedAt + 0,
      certainty: input.certainty,
    },
  };
}
