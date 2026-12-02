import { utf8Length } from "./print-line.js";
import { QUERY_WORDS } from "./tokens.js";
import { LINE_SETTINGS } from "./settings.js";

const MAX = (): number => LINE_SETTINGS.longLineMaxBytes.value;

/** Cut a line to the long-line bound on whole ASCII characters. */
function fit(line: string): string {
  return line.length <= MAX() ? line : line.slice(0, MAX());
}

const words = (): string => QUERY_WORDS.map((w) => w.token).join(" ");

/** The one line that says how to ask. States no figure and no level. */
export function notUnderstoodLine(): string {
  return fit(`Not understood. Type a zone code, then SHORT or CREDITS. Words: ${words()}.`);
}

/** HELP: the query words, from the one list. */
export function helpLine(): string {
  return fit(`Type a zone code, then SHORT or CREDITS. Words: ${words()}.`);
}

/** The zone has no answer. States no level. */
export function noAnswerLine(zone: string): string {
  return fit(`No answer for ${zone}.`);
}

/** The zone has a result that cannot be written as a line. States no figure. */
export function unusableLine(zone: string): string {
  return fit(`No usable answer for ${zone}.`);
}

/** OPEN: as many zones as fit, then `+<n>` for the zones left out. */
export function openLine(zones: readonly string[]): string {
  if (zones.length === 0) return "Open: none";
  for (let k = zones.length; k >= 0; k -= 1) {
    const left = zones.length - k;
    const parts = ["Open:", ...zones.slice(0, k), ...(left > 0 ? [`+${left}`] : [])];
    const line = parts.join(" ");
    if (utf8Length(line) <= MAX()) return line;
  }
  return "Open: none";
}

/**
 * One credit line made sendable: the copyright sign becomes "(c)", any other character outside
 * 0x20 to 0x7E becomes "?", and the line is cut at the long-line bound. Otherwise it is as written.
 */
export function sendableCredit(credit: string): string {
  const ascii = credit.replace(/\u00A9/g, "(c)").replace(/[^\x20-\x7E]/g, "?");
  return fit(ascii);
}
