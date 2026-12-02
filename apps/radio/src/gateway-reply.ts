/**
 * Pure reply decisions of the gateway: which lines answer one input line when the source may be
 * unreachable, and how the rate limits cut those lines. No I/O and no clock of its own.
 */
import { encodeCachedAnswerLine, encodeUnreachableLine, encodeWaitLine } from "@flatline/compact";
import type { RateLimiter } from "./rate-limiter.ts";

/** An answer kept in memory from an earlier, reachable moment, with its age at the time of use. */
export interface CachedAnswer {
  readonly lines: readonly string[];
  readonly ageSeconds: number;
}

export interface ChoiceInput {
  /** The answer lines, or null when the source was unreachable. */
  readonly answer: readonly string[] | null;
  /** The last answer to this same query, or null when there is none. */
  readonly cached: CachedAnswer | null;
  /** Age of the last answer the source gave for anything, when the source reports it. */
  readonly lastAnswerAgeSeconds: number | null;
  readonly maxCachedAnswerSeconds: number;
}

const minutes = (seconds: number): number => Math.floor(Math.max(0, seconds) / 60);

/**
 * The lines that answer one query, before the limits. Reachable: the answer. Unreachable with a
 * cached answer inside the maximum age: that answer, age first. Unreachable otherwise: one line
 * with the age and no figure. A cached answer older than the maximum is never repeated.
 */
export function chooseLines(input: ChoiceInput): readonly string[] {
  if (input.answer !== null) return input.answer;
  const { cached } = input;
  if (cached !== null && cached.ageSeconds <= input.maxCachedAnswerSeconds) {
    return cached.lines.map((line) => encodeCachedAnswerLine(line, minutes(cached.ageSeconds)));
  }
  const age = cached !== null ? cached.ageSeconds : input.lastAnswerAgeSeconds;
  return [encodeUnreachableLine(age === null ? null : minutes(age))];
}

/**
 * Count each line against the limits and return what is written. The first sender-limited line
 * ends the block with one wait line (which also counts against the station). The first
 * station-limited line ends the block with one empty line. Every line written is counted.
 */
export function applyLimits(
  lines: readonly string[],
  sender: string | null,
  limiter: RateLimiter,
): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const verdict = limiter.checkAndCount(sender);
    if (verdict.kind === "ok") out.push(line);
    else if (verdict.kind === "sender_limited") {
      return [...out, encodeWaitLine(verdict.waitSeconds)];
    } else return [...out, ""];
  }
  return out;
}
