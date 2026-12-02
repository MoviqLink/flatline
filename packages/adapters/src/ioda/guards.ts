// Hand-written type guards for the raw shapes of an IODA signals response.
// Plain predicates, no schema library, no node: imports.

export interface IodaSeriesHeader {
  readonly datasource: string;
  readonly from: number;
  readonly step: number;
  readonly values: readonly unknown[];
}

export interface IodaSeries {
  readonly datasource: string;
  readonly from: number;
  readonly step: number;
  readonly values: readonly (number | null)[];
}

export interface IodaResponse {
  readonly data: readonly unknown[];
  readonly error: unknown;
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** Response envelope: an object with a `data` array and an `error` key (null when fine). */
export function isIodaResponse(x: unknown): x is IodaResponse {
  return isRecord(x) && Array.isArray(x["data"]) && "error" in x;
}

/** True when every entry is a finite number or null. Nested lists and objects fail. */
export function isNumbersAndNulls(x: unknown): x is readonly (number | null)[] {
  if (!Array.isArray(x)) return false;
  for (const v of x as unknown[]) {
    if (v === null) continue;
    if (typeof v !== "number" || !Number.isFinite(v)) return false;
  }
  return true;
}

/** Series header: datasource string, numeric `from`, positive `step`, and a `values` array (contents unchecked). */
export function isIodaSeriesHeader(x: unknown): x is IodaSeriesHeader {
  if (!isRecord(x)) return false;
  const { datasource, from, step, values } = x;
  return (
    typeof datasource === "string" &&
    typeof from === "number" &&
    Number.isFinite(from) &&
    typeof step === "number" &&
    Number.isFinite(step) &&
    step > 0 &&
    Array.isArray(values)
  );
}

/** A full series: valid header and `values` holding only numbers and nulls. */
export function isIodaSeries(x: unknown): x is IodaSeries {
  return isIodaSeriesHeader(x) && isNumbersAndNulls(x.values);
}

/** A list in which every item is a full series. */
export function isIodaSeriesList(x: unknown): x is readonly IodaSeries[] {
  return Array.isArray(x) && (x as unknown[]).every(isIodaSeries);
}
