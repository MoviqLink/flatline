/**
 * Maidenhead locator conversion for the wspr adapter.
 *
 * Only the four-character form (field and square) is accepted, so a position
 * returned from here is never finer than the locator it came from. The
 * function is pure and never throws.
 */

/** Centre of a four-character locator, in decimal degrees. */
export interface LocatorCentre {
  lat: number;
  lon: number;
}

const FIELD_A = "A".charCodeAt(0);
const FIELD_COUNT = 18; // letters A to R
const DIGIT_0 = "0".charCodeAt(0);

function fieldIndex(ch: string): number | null {
  const n = ch.toUpperCase().charCodeAt(0) - FIELD_A;
  return ch.length === 1 && n >= 0 && n < FIELD_COUNT ? n : null;
}

function digitIndex(ch: string): number | null {
  const n = ch.charCodeAt(0) - DIGIT_0;
  return ch.length === 1 && n >= 0 && n <= 9 ? n : null;
}

/**
 * Convert a four-character Maidenhead locator (two letters A to R, two digits)
 * to the centre of its square: 2 degrees of longitude by 1 degree of latitude.
 * Letters are accepted in either case. Returns null for anything else,
 * including a locator of any other length.
 */
export function locatorCentre(text: unknown): LocatorCentre | null {
  if (typeof text !== "string" || text.length !== 4) return null;
  const fieldLon = fieldIndex(text.charAt(0));
  const fieldLat = fieldIndex(text.charAt(1));
  const squareLon = digitIndex(text.charAt(2));
  const squareLat = digitIndex(text.charAt(3));
  if (fieldLon === null || fieldLat === null || squareLon === null || squareLat === null) {
    return null;
  }
  return {
    lat: -90 + fieldLat * 10 + squareLat + 0.5,
    lon: -180 + fieldLon * 20 + squareLon * 2 + 1,
  };
}

/** True when `text` is a valid four-character locator. */
export function isFourCharLocator(text: unknown): boolean {
  return locatorCentre(text) !== null;
}
