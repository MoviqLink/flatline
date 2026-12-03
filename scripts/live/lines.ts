// The answer of a zone as one line of text, for a radio link: the long and the short line of
// packages/compact. A zone with no reading is encoded with the no-witness mark, never as a
// normal reading.
import { encodeLine } from "@flatline/compact";
import type { ZoneResult } from "@flatline/engine";
import { NO_WITNESS_NOTE } from "./no-reading.ts";

export interface ZoneLines {
  readonly line: string | null;
  readonly lineShort: string | null;
}

export function answerLines(result: ZoneResult, noReading: boolean): ZoneLines {
  const r: ZoneResult = noReading ? { ...result, note: NO_WITNESS_NOTE } : result;
  const long = encodeLine(r, "long", { origin: "live" });
  const short = encodeLine(r, "short", { origin: "live" });
  return {
    line: long.ok ? long.line : null,
    lineShort: short.ok ? short.line : null,
  };
}
