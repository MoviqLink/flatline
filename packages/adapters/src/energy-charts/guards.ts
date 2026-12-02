// Hand-written type guards and the shared series builder for energy-charts payloads.
// Plain predicates, no schema library, no node: imports.

import type { IrregularSeries, LevelSeries, Zone } from "../types.js";

export interface PublicPowerResponse {
  readonly unix_seconds: readonly unknown[];
  readonly production_types: readonly unknown[];
}

export interface ProductionTypeEntry {
  readonly name: string;
  readonly data: readonly (number | null)[];
}

export interface FrequencyResponse {
  readonly unix_seconds: readonly unknown[];
  readonly data: readonly unknown[];
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** True when every entry is a finite number or null. */
function isNumbersAndNulls(x: unknown): x is readonly (number | null)[] {
  if (!Array.isArray(x)) return false;
  for (const v of x as unknown[]) {
    if (v === null) continue;
    if (typeof v !== "number" || !Number.isFinite(v)) return false;
  }
  return true;
}

/** Envelope of a public_power response: lists `unix_seconds` and `production_types`. */
export function isPublicPowerResponse(x: unknown): x is PublicPowerResponse {
  return isRecord(x) && Array.isArray(x["unix_seconds"]) && Array.isArray(x["production_types"]);
}

/**
 * One production type: a non-empty string `name` and a `data` list of finite
 * numbers and nulls. When `expectedLength` is given, `data` must have exactly
 * that length (the length of `unix_seconds`).
 */
export function isProductionTypeEntry(
  x: unknown,
  expectedLength?: number,
): x is ProductionTypeEntry {
  if (!isRecord(x)) return false;
  const name = x["name"];
  if (typeof name !== "string" || name === "") return false;
  const data = x["data"];
  if (!isNumbersAndNulls(data)) return false;
  return expectedLength === undefined || data.length === expectedLength;
}

/** Envelope of a frequency response: lists `unix_seconds` and `data`. */
export function isFrequencyResponse(x: unknown): x is FrequencyResponse {
  return isRecord(x) && Array.isArray(x["unix_seconds"]) && Array.isArray(x["data"]);
}

/** True when `x` is a non-empty list of integers in strictly increasing order. */
export function isStrictlyIncreasingTimes(x: unknown): x is readonly number[] {
  if (!Array.isArray(x) || x.length === 0) return false;
  let previous = Number.NEGATIVE_INFINITY;
  for (const t of x as unknown[]) {
    if (typeof t !== "number" || !Number.isInteger(t) || t <= previous) return false;
    previous = t;
  }
  return true;
}

/**
 * Builds one series from `unix_seconds` and a `data` array of the same length.
 * Returns null when the times are not a non-empty, strictly increasing list of
 * integers, or when `data` is not a same-length list of finite numbers and nulls.
 * The result is a regular series when consecutive times differ by one constant
 * positive step (two or more points), otherwise an irregular series with the
 * same times and values. Nulls stay null and every point is kept.
 */
export function buildSeries(
  unixSeconds: unknown,
  data: unknown,
  signal: string,
  zone: Zone,
): LevelSeries | IrregularSeries | null {
  if (!isStrictlyIncreasingTimes(unixSeconds)) return null;
  if (!isNumbersAndNulls(data) || data.length !== unixSeconds.length) return null;

  const first = unixSeconds[0] as number;
  if (unixSeconds.length >= 2) {
    const step = (unixSeconds[1] as number) - first;
    let constant = true;
    for (let i = 2; i < unixSeconds.length; i++) {
      if ((unixSeconds[i] as number) - (unixSeconds[i - 1] as number) !== step) {
        constant = false;
        break;
      }
    }
    if (constant) {
      return { kind: "regular", zone, signal, from: first, step, values: [...data] };
    }
  }
  return {
    kind: "irregular",
    zone,
    signal,
    points: unixSeconds.map((t, i) => ({ t, value: data[i] as number | null })),
  };
}
