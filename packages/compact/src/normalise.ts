import { LINE_SETTINGS } from "./settings.js";

const PRINTABLE = /^[\x20-\x7E]*$/;

/**
 * Normalise a typed query: trim, collapse runs of spaces, upper-case. Returns null when the text is
 * longer than the query bound or holds a character outside 0x20 to 0x7E (control characters, line
 * breaks, tabs, anything not ASCII). The length is checked before any other work.
 */
export function normalise(text: unknown): string | null {
  if (typeof text !== "string") return null;
  if (text.length > LINE_SETTINGS.maxQueryCharacters.value) return null;
  if (!PRINTABLE.test(text)) return null;
  return text.trim().replace(/ +/g, " ").toUpperCase();
}
