/**
 * Fact assembly (Requirements 2 and 34).
 *
 * A `FactBuilder` stamps every figure of one zone result with the bin it is about, the retrieval
 * time that the caller passes in, a sorted list of source ids and a certainty. It never changes a
 * value: a Red Eléctrica figure goes in as the source published it, under the source's own id,
 * with the date of last update as `retrievedAt` (Requirement 34). The first failure of `makeFact`
 * is kept and returned by `error()`; later figures are still built so that one pass reports it.
 *
 * Local state only; no input is changed.
 */
import { makeFact } from "../types/fact.js";
import type { Certainty, Fact, Unit } from "../types/fact.js";
import type { EngineError } from "../types/errors.js";
import type { IntervalFact } from "../types/zone-result.js";
import type { Bin } from "../types/witness.js";

/** A dark-share-like interval as piece 4 and piece 9 produce it. */
export interface RawInterval {
  readonly lower: number;
  readonly upper: number;
  readonly intervalWidened: boolean;
  readonly fullRangeNoBetaFit: boolean;
}

export interface FactBuilder {
  /** One Fact. `retrievedAt` defaults to the builder's. */
  fact(
    value: number,
    unit: Unit,
    sourceId: readonly string[],
    certainty: Certainty,
    retrievedAt?: number,
  ): Fact;
  /** An interval of `unit`, each bound a Fact; `lower` null stays null (unbounded). */
  interval(
    raw: Omit<RawInterval, "lower"> & { readonly lower: number | null },
    unit: Unit,
    sourceId: readonly string[],
    certainty: Certainty,
  ): IntervalFact;
  /** The first error met, or null. */
  error(): EngineError | null;
}

const PLACEHOLDER: Fact = {
  value: 0,
  unit: "count",
  sourceId: [],
  observedAt: 0,
  retrievedAt: 0,
  certainty: "inferred",
};

/** A builder for the figures of one bin. */
export function factBuilder(observedAt: Bin, retrievedAt: number): FactBuilder {
  let first: EngineError | null = null;
  const fact: FactBuilder["fact"] = (value, unit, sourceId, certainty, at = retrievedAt) => {
    const made = makeFact({ value, unit, sourceId, observedAt, retrievedAt: at, certainty });
    if (made.ok) return made.value;
    first ??= made.error;
    return PLACEHOLDER;
  };
  return {
    fact,
    interval: (raw, unit, sourceId, certainty) => ({
      lower: raw.lower === null ? null : fact(raw.lower, unit, sourceId, certainty),
      upper: fact(raw.upper, unit, sourceId, certainty),
      intervalWidened: raw.intervalWidened,
      fullRangeNoBetaFit: raw.fullRangeNoBetaFit,
    }),
    error: () => first,
  };
}

/**
 * The certainty of a figure that is taken straight from a witness (Requirement 2.2, 2.3): a grid
 * operator's own publication is `official`, a count from any other witness is `measured`, and a
 * figure the caller passes in from `reference/` is `reference`.
 */
export function witnessCertainty(origin: "operator" | "witness" | "reference"): Certainty {
  return origin === "operator" ? "official" : origin === "reference" ? "reference" : "measured";
}
