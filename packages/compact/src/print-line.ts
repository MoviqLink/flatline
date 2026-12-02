import type { Kind, Level } from "@flatline/engine";
import type { LineFields, Size } from "./fields.js";
import { formatTime, formatUnit } from "./format.js";
import { LINE_SETTINGS } from "./settings.js";
import { TOKENS } from "./tokens.js";

type Drop = "easing" | "since" | "blocks" | "interval" | "share";

/** Requirement 1.6, 3.5 and the design: the order in which optional fields are given up. */
const DROP_ORDER: Readonly<Record<Size, readonly Drop[]>> = {
  long: ["easing", "since", "blocks", "interval", "share"],
  short: ["interval", "easing", "share"],
};

export const LEVEL_TOKEN: Readonly<Record<Level, string>> = {
  none: TOKENS.levelNone.token,
  watch: TOKENS.levelWatch.token,
  confirmed: TOKENS.levelConfirmed.token,
};
export const KIND_WORD: Readonly<Record<Kind, string>> = {
  electrical: TOKENS.kindElectrical.token,
  internet_disruption: TOKENS.kindInternet.token,
  undetermined: TOKENS.kindUndetermined.token,
};
export const KIND_CODE: Readonly<Record<Kind, string>> = {
  electrical: TOKENS.codeElectrical.token,
  internet_disruption: TOKENS.codeInternet.token,
  undetermined: TOKENS.codeUndetermined.token,
};

const originMark = {
  live: "",
  recorded: TOKENS.recorded.token,
  simulation: TOKENS.simulation.token,
};

export function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length;
}

function interval(f: LineFields): string | null {
  if (f.intervalUpper === null) return null;
  const upper = formatUnit(f.intervalUpper);
  if (f.intervalLower === null) return TOKENS.unbounded.token + upper;
  return `${TOKENS.interval.token}${formatUnit(f.intervalLower)}-${upper}`;
}

function render(f: LineFields, size: Size, dropped: ReadonlySet<Drop>): string {
  const long = size === "long";
  const tag = `${TOKENS.format.token}${f.formatVersion}${originMark[f.origin]}`;
  const parts = [tag + (f.provisional ? TOKENS.provisional.token : ""), f.zone, formatTime(f.bin)];
  parts.push(LEVEL_TOKEN[f.level]);
  if (f.kind !== null) parts.push((long ? KIND_WORD : KIND_CODE)[f.kind]);
  parts.push(TOKENS.probability.token + formatUnit(f.pOutage));
  // The no-witness mark of a short line is never given up (Requirement 3.6).
  if (f.noWitness && (!long || !dropped.has("share"))) parts.push(TOKENS.noWitness.token);
  if (!f.noWitness && f.darkShare !== null && !dropped.has("share")) {
    parts.push(TOKENS.darkShare.token + formatUnit(f.darkShare));
    const iv = interval(f);
    if (iv !== null && !dropped.has("interval")) parts.push(iv);
  }
  if (long && f.supportingBlocks !== null && !dropped.has("blocks")) {
    parts.push(TOKENS.blocks.token + String(f.supportingBlocks));
  }
  if (long && f.since !== null && !dropped.has("since")) {
    parts.push(TOKENS.since.token + formatTime(f.since));
  }
  if (f.recovering && !dropped.has("easing")) parts.push(TOKENS.easing.token);
  return parts.join(" ");
}

/**
 * The one function that turns fields into tokens. Optional fields are given up in the order of
 * its size, one at a time and only as far as needed to fit the limit. When even the required
 * fields do not fit, the line with every drop applied is returned and the caller reports it.
 */
export function printLine(fields: LineFields, size: Size): string {
  const max = LINE_SETTINGS[size === "long" ? "longLineMaxBytes" : "shortLineMaxBytes"].value;
  const order = DROP_ORDER[size];
  let line = "";
  for (let n = 0; n <= order.length; n++) {
    line = render(fields, size, new Set(order.slice(0, n)));
    if (utf8Length(line) <= max) return line;
  }
  return line;
}
