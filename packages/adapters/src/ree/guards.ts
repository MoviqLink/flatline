// Hand-written type guards for the raw shapes of a Red Eléctrica demand response.
// Plain predicates, no schema library, no node: imports. None of them throws.

export interface DemandResponse {
  readonly values: readonly unknown[];
  readonly [key: string]: unknown;
}

export interface DemandRow {
  readonly timestamp: number;
  readonly real?: number | null;
  readonly forecast?: number | null;
  readonly scheduled?: number | null;
  readonly [key: string]: unknown;
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** An object whose `values` is a list. */
export function isDemandResponse(x: unknown): x is DemandResponse {
  return isRecord(x) && Array.isArray(x["values"]);
}

/** A value is valid when it is a finite number, null or absent. */
function isValidValue(x: unknown): boolean {
  return x === undefined || x === null || (typeof x === "number" && Number.isFinite(x));
}

/**
 * A row needs an integer `timestamp`. `real`, `forecast` and `scheduled`
 * must each be a finite number, null or absent.
 */
export function isDemandRow(x: unknown): x is DemandRow {
  if (!isRecord(x)) return false;
  const ts = x["timestamp"];
  if (typeof ts !== "number" || !Number.isInteger(ts)) return false;
  return isValidValue(x["real"]) && isValidValue(x["forecast"]) && isValidValue(x["scheduled"]);
}

const ISO_WITH_OFFSET =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|[+-](\d{2}):(\d{2}))$/;

/**
 * True when `x` is a string holding an ISO 8601 date-time with an offset
 * (`Z` or `+hh:mm`), with every field in range. Never throws.
 */
export function isIsoDateTimeWithOffset(x: unknown): x is string {
  if (typeof x !== "string") return false;
  try {
    const m = ISO_WITH_OFFSET.exec(x);
    if (m === null) return false;
    const [, y, mo, d, h, mi, s, oh, om] = m;
    const year = Number(y);
    const month = Number(mo);
    const day = Number(d);
    if (month < 1 || month > 12 || day < 1) return false;
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (day > daysInMonth) return false;
    if (Number(h) > 23 || Number(mi) > 59 || Number(s) > 59) return false;
    if (oh !== undefined && om !== undefined && (Number(oh) > 23 || Number(om) > 59)) return false;
    return !Number.isNaN(Date.parse(x));
  } catch {
    return false;
  }
}
