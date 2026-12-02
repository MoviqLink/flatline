// RIPEstat country-routing-stats adapter. Pure: no network, no clock, no file system.
// Turns one response into three irregular series (routed IPv4 prefixes, routed IPv6
// prefixes, origin networks). Never throws.

import { createSkipCounter, readInput, sourceError, success, unexpectedShape } from "../result.js";
import type {
  AdapterResult,
  IrregularPoint,
  IrregularSeries,
  LevelWitness,
  Zone,
} from "../types.js";
import { isDateTimeString, isRipestatResponse } from "./guards.js";

const SIGNALS = ["v4_prefixes_ris", "v6_prefixes_ris", "asns_ris"] as const;

const HAS_OFFSET = /(Z|[+-]\d{2}:?\d{2})$/;

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** `timeline[0].starttime` as UTC epoch seconds, or undefined when absent or invalid. */
function readStartTime(item: Record<string, unknown>): number | undefined {
  try {
    const timeline = item["timeline"];
    if (!Array.isArray(timeline) || timeline.length === 0) return undefined;
    const first: unknown = timeline[0];
    if (!isRecord(first)) return undefined;
    const raw = first["starttime"];
    if (!isDateTimeString(raw)) return undefined;
    // A date-time without an offset is UTC here, not local time.
    const ms = Date.parse(HAS_OFFSET.test(raw) ? raw : `${raw}Z`);
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Skip accounting unit: one `bad_timeline` per rejected `stats` item, and one
 * kept or `no_value` per counter of every accepted item. `read = kept + skipped`.
 */
export function parseCountryRoutingStats(input: unknown, zone: Zone): AdapterResult<LevelWitness> {
  const parsed = readInput(input);
  if (!parsed.ok) return parsed;
  const body = parsed.value;

  if (!isRipestatResponse(body)) {
    return unexpectedShape("Response is not an object with a status and data.stats list.");
  }
  if (body.status !== "ok") {
    return sourceError("The source reported a status other than ok.");
  }

  const counter = createSkipCounter();
  const points: Record<(typeof SIGNALS)[number], IrregularPoint[]> = {
    v4_prefixes_ris: [],
    v6_prefixes_ris: [],
    asns_ris: [],
  };

  for (const item of body.data.stats) {
    const t = isRecord(item) ? readStartTime(item) : undefined;
    if (!isRecord(item) || t === undefined) {
      counter.skip("bad_timeline");
      continue;
    }
    for (const signal of SIGNALS) {
      const value = item[signal];
      if (typeof value !== "number" || !Number.isFinite(value) || value === -1) {
        counter.skip("no_value");
        continue;
      }
      points[signal].push({ t, value });
      counter.keep();
    }
  }

  const zoneCode = zone.toUpperCase();
  const series: IrregularSeries[] = SIGNALS.map((signal) => ({
    kind: "irregular",
    zone: zoneCode,
    signal,
    points: points[signal].sort((a, b) => a.t - b.t),
  }));

  return success({ kind: "level", series }, counter.report());
}
