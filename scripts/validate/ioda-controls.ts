// Reads one country out of a multi-country IODA response (Requirement 39.2 and 39.4).
// The selection is by `entityCode`. A country that is absent is missing, never zero:
// no series, no value, no evidence. Nothing here writes a payload anywhere.
import { parseSignals } from "@flatline/adapters";
import type { AdapterResult, LevelWitness } from "@flatline/adapters";

export interface IodaEnvelope {
  data: unknown[];
  error: unknown;
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function entityCodeOf(item: unknown): string | null {
  if (!isRecord(item)) return null;
  const code = item["entityCode"];
  return typeof code === "string" ? code : null;
}

/**
 * Keep only the series whose `entityCode` equals `cc`. Real responses hold one
 * list of series per country, a flat list is also accepted; the result is a
 * flat list in the same `{ data, error }` envelope. An input that is not an
 * envelope is returned as `{ data: [], error: "not_an_ioda_response" }`, so
 * that the adapter reports it and the caller never reads it as an empty country.
 */
export function selectCountry(response: unknown, cc: string): IodaEnvelope {
  if (!isRecord(response) || !Array.isArray(response["data"]) || !("error" in response)) {
    return { data: [], error: "not_an_ioda_response" };
  }
  const kept: unknown[] = [];
  for (const item of response["data"] as unknown[]) {
    const inner: unknown[] = Array.isArray(item) ? (item as unknown[]) : [item];
    for (const s of inner) if (entityCodeOf(s) === cc) kept.push(s);
  }
  return { data: kept, error: response["error"] };
}

/** Every `entityCode` present in a response, sorted. */
export function countriesIn(response: unknown): string[] {
  if (!isRecord(response) || !Array.isArray(response["data"])) return [];
  const codes = new Set<string>();
  for (const item of response["data"] as unknown[]) {
    for (const s of Array.isArray(item) ? (item as unknown[]) : [item]) {
      const code = entityCodeOf(s);
      if (code !== null) codes.add(code);
    }
  }
  return [...codes].sort();
}

export type CountrySignals =
  | { status: "missing"; zone: string }
  | { status: "error"; zone: string; result: Extract<AdapterResult<LevelWitness>, { ok: false }> }
  | { status: "present"; zone: string; witness: LevelWitness; skipped: number };

/**
 * Signals of one country. `missing` when the response has no series for it (or
 * the response lacks the country altogether): the caller gives the Families no
 * evidence. An adapter error is reported apart from `missing`.
 */
export function readCountrySignals(response: unknown, cc: string): CountrySignals {
  const selected = selectCountry(response, cc);
  if (selected.error === null && selected.data.length === 0) {
    return { status: "missing", zone: cc };
  }
  const result = parseSignals(selected, cc);
  if (!result.ok) return { status: "error", zone: cc, result };
  return {
    status: "present",
    zone: cc,
    witness: result.witness,
    skipped: result.skipReport.skipped,
  };
}
