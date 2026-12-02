// IODA adapter: turns a raw signals response into level series.
// Pure: no network, no file system, no clock, no node: imports.

import { createSkipCounter, readInput, sourceError, success, unexpectedShape } from "../result.js";
import type { AdapterResult, LevelSeries, LevelWitness, Zone } from "../types.js";
import { isIodaResponse, isIodaSeriesHeader, isNumbersAndNulls } from "./guards.js";

/** Skip reasons of this adapter. */
export const IODA_SKIP_REASONS = ["nested_values", "bad_series_header", "entity_mismatch"] as const;

/**
 * Parse an IODA signals response for one zone. Accepts parsed JSON or the text
 * of the payload. Returns `source_error` when the response `error` is not null
 * (before any series is read), `unexpected_shape` for a wrong top-level shape
 * and `malformed` for text that does not parse. Never throws.
 */
export function parseSignals(input: unknown, zone: Zone): AdapterResult<LevelWitness> {
  try {
    const parsed = readInput(input);
    if (!parsed.ok) return parsed;
    const body = parsed.value;

    if (!isIodaResponse(body)) {
      return unexpectedShape(
        "IODA response must be an object with a `data` array and an `error` key.",
      );
    }
    if (body.error !== null) {
      return sourceError("IODA reported an error for this request.");
    }

    const counter = createSkipCounter();
    const series: LevelSeries[] = [];

    const readSeries = (item: unknown): void => {
      if (!isIodaSeriesHeader(item)) {
        counter.skip("bad_series_header");
        return;
      }
      // A series of another entity is never assigned to this zone.
      const entityCode = (item as { readonly entityCode?: unknown }).entityCode;
      if (typeof entityCode === "string" && entityCode !== zone) {
        counter.skip("entity_mismatch");
        return;
      }
      if (!isNumbersAndNulls(item.values)) {
        counter.skip("nested_values");
        return;
      }
      counter.keep();
      series.push({
        kind: "regular",
        zone,
        signal: item.datasource,
        from: item.from,
        step: item.step,
        values: item.values.slice(),
      });
    };

    for (const item of body.data) {
      if (Array.isArray(item)) {
        for (const inner of item as unknown[]) readSeries(inner);
      } else {
        readSeries(item);
      }
    }

    return success({ kind: "level", series }, counter.report());
  } catch {
    return unexpectedShape("IODA response could not be read.");
  }
}
