// What the radio desk shows for one query: the gateway's own reply lines, their sizes and the words.
import type { Language } from "../../i18n/translate.js";
import { LINE_SETTINGS } from "@flatline/compact";
import type { Lookup } from "@flatline/compact";
import { replyLines } from "@flatline/radio/desk";
import { describeLine, type DecodedField } from "./decode-words.js";

export interface DeskReply {
  readonly lines: readonly string[];
  /** UTF-8 bytes of each line. */
  readonly bytes: readonly number[];
  readonly limit: number;
  readonly decoded: readonly DecodedField[] | null;
}

const encoder = new TextEncoder();

/** The limit that applies: the short line for a SHORT query, the long line otherwise. */
export const limitFor = (query: string): number =>
  /\bSHORT\b/i.test(query)
    ? LINE_SETTINGS.shortLineMaxBytes.value
    : LINE_SETTINGS.longLineMaxBytes.value;

/** The same call the gateway makes for a typed line: no sender, so the line is the query. */
export function deskReply(query: string, lookup: Lookup, language: Language = "en"): DeskReply {
  const lines = replyLines(query, query, lookup);
  return {
    lines,
    bytes: lines.map((l) => encoder.encode(l).length),
    limit: limitFor(query),
    decoded: lines[0] === undefined ? null : describeLine(lines[0], language),
  };
}
