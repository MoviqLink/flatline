/**
 * The fixed gateway replies that are not Answer_Lines: source unreachable, cached answer with
 * its age, and the rate-limit line. None of them carries a level, P or D token.
 */
import { LINE_SETTINGS } from "./settings.js";
import { TOKENS } from "./tokens.js";

const tag = (): string => `${TOKENS.format.token}${LINE_SETTINGS.formatVersion.value}`;

/** A whole number of minutes or seconds, or null when the input cannot be one. */
function wholeNumber(x: unknown): number | null {
  if (typeof x !== "number" || Number.isNaN(x) || x < 0) return null;
  const n = Math.floor(x);
  return Number.isSafeInteger(n) ? n : Number.MAX_SAFE_INTEGER;
}

/**
 * `FL1 UNREACHABLE AGE=<n>M` when an earlier answer exists, `FL1 UNREACHABLE NOCACHE` when
 * there is none or the age is not a usable number. Never states a figure about a zone.
 */
export function encodeUnreachableLine(ageMinutes: number | null): string {
  const age = ageMinutes === null ? null : wholeNumber(ageMinutes);
  const rest = age === null ? TOKENS.noCache.token : `${TOKENS.age.token}${age}M`;
  return `${tag()} ${TOKENS.unreachable.token} ${rest}`;
}

/**
 * A cached answer with its age first, so that it is read as old. Only prefixes: the line is
 * not read or changed. An age that is not a usable number gives the NOCACHE line instead, and
 * the cached line is not repeated.
 */
export function encodeCachedAnswerLine(line: string, ageMinutes: number): string {
  const age = wholeNumber(ageMinutes);
  if (age === null) return encodeUnreachableLine(null);
  return `${TOKENS.age.token}${age}M ${line}`;
}

/** `FL1 WAIT <n>S`, the seconds rounded up, for the gateway's rate-limit reply. */
export function encodeWaitLine(seconds: number): string {
  const n = typeof seconds === "number" && seconds > 0 ? wholeNumber(Math.ceil(seconds)) : 0;
  return `${tag()} ${TOKENS.wait.token} ${n ?? 0}S`;
}
