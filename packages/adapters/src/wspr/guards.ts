/**
 * Hand-written type guards and small helpers for the raw wspr payloads.
 *
 * The guards check only the shape the adapter relies on. Value-level problems
 * that the adapter counts under their own skip reason (an unknown receiver, a
 * bad zone) are left to the adapter. Nothing here reads or keeps anything about
 * the operator.
 */

import { isFourCharLocator } from "./locator.js";

/** One receiver of the reduced archive, as published. */
export interface RawReceiverRecord {
  rx: string;
  loc?: string | null;
  country?: string | null;
  region?: string | null;
}

/** One report row of the reduced archive, as published. */
export interface RawWsprReport {
  rx?: unknown;
  timestamp: number;
  spots?: number | null;
}

/** A column description of a wspr.live `meta` array. */
export interface RawMetaColumn {
  name: string;
  type?: string;
}

/** The wspr.live JSON result object, with rows still unchecked. */
export interface RawWsprResultObject {
  meta: unknown[];
  data: unknown[];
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

/** Region_Zone: upper-case country code, a hyphen, one to three upper-case letters or digits. */
const REGION_ZONE = /^[A-Z]{2}-[A-Z0-9]{1,3}$/;
const COUNTRY_CODE = /^[A-Z]{2}$/;

/** True for a Region_Zone such as `ES-IB`. */
export function isRegionZone(x: unknown): x is string {
  return typeof x === "string" && REGION_ZONE.test(x);
}

/** True for an upper-case ISO 3166-1 alpha-2 shaped country code. */
export function isCountryCode(x: unknown): x is string {
  return typeof x === "string" && COUNTRY_CODE.test(x);
}

/**
 * Trim and upper-case a call sign. Returns null for a missing, non-string or
 * empty (after trimming) value. This is the single identity rule for a
 * receiver: both parsers use it, so the same call sign gives the same id.
 */
export function normaliseCallSign(x: unknown): string | null {
  if (typeof x !== "string") return null;
  const id = x.trim().toUpperCase();
  return id === "" ? null : id;
}

/**
 * A receiver record: an object with a usable `rx`, a `loc` that is absent,
 * null or a four-character locator, and string-or-null `country` and `region`.
 * Whether the zone is valid is decided by the adapter.
 */
export function isReceiverRecord(x: unknown): x is RawReceiverRecord {
  if (!isObject(x)) return false;
  return (
    normaliseCallSign(x["rx"]) !== null &&
    isOptional(x["loc"], isFourCharLocator) &&
    isOptional(x["country"], isString) &&
    isOptional(x["region"], isString)
  );
}

/**
 * A report row: an object with a finite `timestamp` and a `spots` that is
 * absent, null or a positive number. `rx` is not checked here, because a row
 * with a missing or unknown `rx` is `unknown_receiver`, not `bad_report`.
 */
export function isWsprReport(x: unknown): x is RawWsprReport {
  if (!isObject(x)) return false;
  return (
    isFiniteNumber(x["timestamp"]) && isOptional(x["spots"], (v) => isFiniteNumber(v) && v > 0)
  );
}

/** Top-level shape of a wspr.live result: an object whose `meta` and `data` are arrays. */
export function isWsprResultObject(x: unknown): x is RawWsprResultObject {
  return isObject(x) && Array.isArray(x["meta"]) && Array.isArray(x["data"]);
}

/** A `meta` entry that carries a column `name`. */
export function isMetaColumn(x: unknown): x is RawMetaColumn {
  return isObject(x) && typeof x["name"] === "string";
}
