// energy-charts adapter. Pure: no network, no clock, no file system.
// Turns a public_power or frequency response into level series. Never throws.

import { createSkipCounter, readInput, sourceError, success, unexpectedShape } from "../result.js";
import type {
  AdapterContext,
  AdapterResult,
  IrregularSeries,
  LevelSeries,
  LevelWitness,
  Zone,
} from "../types.js";
import {
  buildSeries,
  isFrequencyResponse,
  isProductionTypeEntry,
  isPublicPowerResponse,
  isStrictlyIncreasingTimes,
} from "./guards.js";

/** A status outside 200 to 299 is a source error. The message holds the number only. */
function statusFailure(context: AdapterContext | undefined) {
  const status = context?.httpStatus;
  if (status === undefined) return undefined;
  if (Number.isInteger(status) && status >= 200 && status <= 299) return undefined;
  return sourceError(`The source answered with HTTP status ${String(status)}.`);
}

/**
 * One series per `production_types` entry, `signal` equal to its `name`, in
 * input order (duplicates kept). Each entry is one read record; an entry with a
 * bad name or bad data is skipped as `bad_series`.
 */
export function parsePublicPower(
  input: unknown,
  zone: Zone,
  context?: AdapterContext,
): AdapterResult<LevelWitness> {
  const failed = statusFailure(context);
  if (failed) return failed;

  const parsed = readInput(input);
  if (!parsed.ok) return parsed;
  const body = parsed.value;

  if (!isPublicPowerResponse(body)) {
    return unexpectedShape(
      "Response is not an object with unix_seconds and production_types lists.",
    );
  }
  if (!isStrictlyIncreasingTimes(body.unix_seconds)) {
    return unexpectedShape(
      "unix_seconds is not a non-empty, strictly increasing list of integers.",
    );
  }

  const length = body.unix_seconds.length;
  const counter = createSkipCounter();
  const series: (LevelSeries | IrregularSeries)[] = [];

  for (const entry of body.production_types) {
    if (!isProductionTypeEntry(entry, length)) {
      counter.skip("bad_series");
      continue;
    }
    const built = buildSeries(body.unix_seconds, entry.data, entry.name, zone);
    if (built === null) {
      counter.skip("bad_series");
      continue;
    }
    series.push(built);
    counter.keep();
  }

  return success({ kind: "level", series }, counter.report());
}

/** One series with `signal` `"frequency"`, counted as one read record. */
export function parseFrequency(
  input: unknown,
  zone: Zone,
  context?: AdapterContext,
): AdapterResult<LevelWitness> {
  const failed = statusFailure(context);
  if (failed) return failed;

  const parsed = readInput(input);
  if (!parsed.ok) return parsed;
  const body = parsed.value;

  if (!isFrequencyResponse(body)) {
    return unexpectedShape("Response is not an object with unix_seconds and data lists.");
  }
  if (!isStrictlyIncreasingTimes(body.unix_seconds)) {
    return unexpectedShape(
      "unix_seconds is not a non-empty, strictly increasing list of integers.",
    );
  }

  const built = buildSeries(body.unix_seconds, body.data, "frequency", zone);
  if (built === null) {
    return unexpectedShape("data is not a list of finite numbers and nulls, one per time.");
  }

  const counter = createSkipCounter();
  counter.keep();
  return success({ kind: "level", series: [built] }, counter.report());
}
