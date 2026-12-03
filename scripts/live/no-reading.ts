// A zone with no usable witness has "no reading". It is never "normal": the engine's level
// "none" says that witnesses reported and saw nothing, which is a different answer.
import type { ZoneResult } from "@flatline/engine";

export const NO_WITNESS_NOTE = "No witnesses here";

export function hasNoReading(r: ZoneResult): boolean {
  return r.note === NO_WITNESS_NOTE || r.witnesses.used.length === 0;
}
