import type { Kind } from "@flatline/engine";
import { KIND_CODE, KIND_WORD } from "./print-line.js";
import { TOKENS } from "./tokens.js";

export type FieldName =
  "kind" | "probability" | "darkShare" | "interval" | "blocks" | "since" | "easing";

const KINDS: readonly Kind[] = ["electrical", "internet_disruption", "undetermined"];

/** The kind a kind word or a Kind_Code stands for, or null when the token is neither. */
export function kindOf(token: string): Kind | null {
  for (const k of KINDS) if (token === KIND_WORD[k] || token === KIND_CODE[k]) return k;
  return null;
}

/** Which optional field a token belongs to, by its label alone. Null when it is none. */
export function fieldNameOf(token: string): FieldName | null {
  if (kindOf(token) !== null) return "kind";
  if (token === TOKENS.noWitness.token) return "darkShare";
  if (token === TOKENS.easing.token) return "easing";
  if (token.startsWith(TOKENS.since.token)) return "since";
  const label = token.charAt(0);
  const digit = /^\d/.test(token.charAt(1)) || token.startsWith(TOKENS.unbounded.token);
  if (!digit) return null;
  if (label === TOKENS.probability.token) return "probability";
  if (label === TOKENS.darkShare.token) return "darkShare";
  if (label === TOKENS.interval.token) return "interval";
  if (label === TOKENS.blocks.token) return "blocks";
  return null;
}

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const U = "(\\d\\.\\d\\d)";

/** `I<lo>-<hi>` or `IU-<hi>`; group 1 is the lower bound, absent when unbounded. */
export const INTERVAL = new RegExp(`^${esc(TOKENS.interval.token)}(?:${U}|U)-${U}$`);
export const PROBABILITY = new RegExp(`^${esc(TOKENS.probability.token)}${U}$`);
export const DARK_SHARE = new RegExp(`^${esc(TOKENS.darkShare.token)}${U}$`);
export const BLOCKS = new RegExp(`^${esc(TOKENS.blocks.token)}(\\d{1,2})$`);
/** Groups: version digits, replay mark, provisional mark. */
export const TAG = new RegExp(
  `^${esc(TOKENS.format.token)}(\\d+)(${esc(TOKENS.recorded.token)}|${esc(TOKENS.simulation.token)})?` +
    `(${esc(TOKENS.provisional.token)})?$`,
);
