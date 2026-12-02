/**
 * Number and time formats of an Answer_Line. Pure. No clock: the Date objects below are built
 * from a value that is passed in.
 */

/** Largest bin that still has a four-digit year. */
const MAX_BIN_SECONDS = 253402300799;

/** A zone: a country code, or a country code, a hyphen and one to three upper-case letters or digits. */
export const ZONE = /^[A-Z]{2}(?:-[A-Z0-9]{1,3})?$/;

/** True for a finite number in 0..1. */
export function isUnit(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1;
}

/** Two digits after the point, the one rounding the line uses. */
export function formatUnit(x: number): string {
  return x.toFixed(2);
}

/** The value a decoder reads back for `x`. */
export function roundUnit(x: number): number {
  return Number(formatUnit(x));
}

/** Parse `0.00` to `1.00`. Null when the text is not that shape or lies above 1. */
export function parseUnit(text: string): number | null {
  if (!/^\d\.\d\d$/.test(text)) return null;
  const x = Number(text);
  return x <= 1 ? x : null;
}

/** True for a bin that can be written as YYYYMMDDTHHMMZ. */
export function isWritableBin(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= MAX_BIN_SECONDS;
}

/** UTC epoch seconds to `YYYYMMDDTHHMMZ`, minute resolution (floor). */
export function formatTime(bin: number): string {
  const d = new Date(Math.floor(bin / 60) * 60000);
  const p = (n: number, w: number): string => String(n).padStart(w, "0");
  return (
    p(d.getUTCFullYear(), 4) +
    p(d.getUTCMonth() + 1, 2) +
    p(d.getUTCDate(), 2) +
    "T" +
    p(d.getUTCHours(), 2) +
    p(d.getUTCMinutes(), 2) +
    "Z"
  );
}

/** `YYYYMMDDTHHMMZ` to UTC epoch seconds. Null when it is not a real minute. */
export function parseTime(text: string): number | null {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)Z$/.exec(text);
  if (m === null) return null;
  const n = m.slice(1).map(Number) as [number, number, number, number, number];
  const ms = Date.UTC(n[0], n[1] - 1, n[2], n[3], n[4]);
  return Number.isFinite(ms) && formatTime(ms / 1000) === text ? ms / 1000 : null;
}
