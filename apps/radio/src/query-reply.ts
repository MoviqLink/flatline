/**
 * The pure part of the gateway's reply: the input-size check and the parser call. No Node import,
 * so a browser can run the very same code (the radio desk of the site does).
 */
import { answerQuery } from "@flatline/compact";
import type { Lookup } from "@flatline/compact";
import { RADIO_SETTINGS } from "./settings.ts";

/** A lookup with no zones, used to get the not-understood line without parsing the text. */
const EMPTY: Lookup = { resultFor: () => null, openZones: () => [], creditLinesFor: () => [] };

const encoder = new TextEncoder();

/** True when the whole input line is longer than the bound, in UTF-8 bytes. */
export function inputTooLong(raw: string): boolean {
  return encoder.encode(raw).length > RADIO_SETTINGS.maxInputBytes.value;
}

/** The reply lines for one typed query: the not-understood line when the input is too long. */
export function replyLines(raw: string, query: string, lookup: Lookup): readonly string[] {
  return inputTooLong(raw) ? answerQuery("", EMPTY) : answerQuery(query, lookup);
}

/** The lines that answer an input that is too long, or empty. */
export const notUnderstoodLines = (): readonly string[] => answerQuery("", EMPTY);
