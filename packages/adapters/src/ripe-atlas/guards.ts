/**
 * Hand-written type guards for the raw RIPE Atlas payloads.
 *
 * The guards check only the shape the adapter relies on. Value-level problems
 * (a probe without a country, an unknown event name) are the adapter's job and
 * are counted as skips, so the guards stay permissive about them.
 */

/** One probe of the daily probe archive, as published. */
export interface RawProbe {
  id: number;
  country_code?: string | null;
  asn_v4?: number | null;
  status_name?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

/** The daily probe archive: `{ meta, objects: [...] }`. */
export interface RawProbeArchive {
  meta: Record<string, unknown>;
  objects: unknown[];
}

/** One record of the connection log, as published. */
export interface RawConnectionRecord {
  timestamp: number;
  prb_id: number;
  event: string;
  asn: number | null;
}

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isFiniteNumber(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

/** A field that may be absent, null, or a value accepted by `check`. */
function isOptional(x: unknown, check: (v: unknown) => boolean): boolean {
  return x === undefined || x === null || check(x);
}

const isString = (x: unknown): boolean => typeof x === "string";

export function isProbe(x: unknown): x is RawProbe {
  if (!isObject(x)) return false;
  return (
    isFiniteNumber(x["id"]) &&
    isOptional(x["country_code"], isString) &&
    isOptional(x["asn_v4"], isFiniteNumber) &&
    isOptional(x["status_name"], isString) &&
    isOptional(x["latitude"], isFiniteNumber) &&
    isOptional(x["longitude"], isFiniteNumber)
  );
}

/**
 * Top-level shape of the probe archive. Individual probes are not checked
 * here: a malformed probe is skipped by the adapter, not a reason to reject
 * the whole archive. Use `isProbe` on each element.
 */
export function isProbeArchive(x: unknown): x is RawProbeArchive {
  return isObject(x) && isObject(x["meta"]) && Array.isArray(x["objects"]);
}

export function isConnectionRecord(x: unknown): x is RawConnectionRecord {
  if (!isObject(x)) return false;
  return (
    isFiniteNumber(x["timestamp"]) &&
    isFiniteNumber(x["prb_id"]) &&
    typeof x["event"] === "string" &&
    (x["asn"] === null || isFiniteNumber(x["asn"]))
  );
}

/** Top-level shape of the connection log: a bare array. */
export function isConnectionLog(x: unknown): x is unknown[] {
  return Array.isArray(x);
}
