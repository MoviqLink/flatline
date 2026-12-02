// Red Eléctrica demand adapter. Pure: no network, no file system, no clock, no node: imports.
// Turns one demand response into three irregular series (real, forecast, scheduled).
// Never throws.

import {
  createSkipCounter,
  failure,
  readInput,
  sourceError,
  success,
  unexpectedShape,
} from "../result.js";
import type { RegistryEntry } from "../registry/witness-registry.js";
import type {
  AdapterContext,
  AdapterResult,
  IrregularPoint,
  IrregularSeries,
  LevelWitness,
  Zone,
} from "../types.js";
import { isDemandResponse, isDemandRow, isIsoDateTimeWithOffset } from "./guards.js";

/** Skip reasons of this adapter. */
export const REE_SKIP_REASONS = ["bad_row"] as const;

const SIGNALS = ["real", "forecast", "scheduled"] as const;

/** A level witness from the grid operator, with the source's own update time. */
export interface REEWitness extends LevelWitness {
  certainty: "official";
  /** The `lastUpdate` string of the source, unaltered. */
  lastUpdate: string;
}

/**
 * Parse a Red Eléctrica demand response for one zone. Accepts parsed JSON or the
 * text of the payload. Returns `source_error` for an HTTP status outside 200 to
 * 299 (body not read), `malformed` for text that does not parse, and
 * `unexpected_shape` for a wrong shape, a bad `lastUpdate` or kept rows whose
 * timestamps are not strictly increasing. Never throws.
 */
export function parseDemand(
  input: unknown,
  zone: Zone,
  context?: AdapterContext,
): AdapterResult<REEWitness> {
  try {
    const status = context?.httpStatus;
    if (status !== undefined && !(status >= 200 && status <= 299)) {
      return sourceError(`The source answered with HTTP status ${String(status)}.`);
    }

    const parsed = readInput(input);
    if (!parsed.ok) return parsed;
    const body = parsed.value;

    if (!isDemandResponse(body)) {
      return unexpectedShape("Response must be an object with a `values` list.");
    }
    const lastUpdate = body["lastUpdate"];
    if (!isIsoDateTimeWithOffset(lastUpdate)) {
      return unexpectedShape("`lastUpdate` is missing or not an ISO 8601 date-time with offset.");
    }

    const counter = createSkipCounter();
    const points: Record<(typeof SIGNALS)[number], IrregularPoint[]> = {
      real: [],
      forecast: [],
      scheduled: [],
    };
    let previous = -Infinity;
    let increasing = true;

    for (const row of body.values) {
      if (!isDemandRow(row)) {
        counter.skip("bad_row");
        continue;
      }
      counter.keep();
      if (row.timestamp <= previous) increasing = false;
      previous = row.timestamp;
      for (const signal of SIGNALS) {
        const value = row[signal];
        points[signal].push({ t: row.timestamp, value: value ?? null });
      }
    }

    if (!increasing) {
      return unexpectedShape("Row timestamps are not strictly increasing.");
    }

    const zoneCode = zone.toUpperCase();
    const series: IrregularSeries[] = SIGNALS.map((signal) => ({
      kind: "irregular",
      zone: zoneCode,
      signal,
      points: points[signal],
    }));

    return success(
      { kind: "level", series, certainty: "official", lastUpdate } as REEWitness,
      counter.report(),
    );
  } catch {
    return failure("unexpected_shape", "Response could not be read.");
  }
}

/** The entry's credit line with `<date>` replaced by the source's `lastUpdate`. */
export function creditLineFor(entry: RegistryEntry, witness: REEWitness): string {
  return entry.creditLine.split("<date>").join(witness.lastUpdate);
}
