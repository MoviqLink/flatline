import { translator, type Language } from "../../i18n/translate.js";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { GridZone } from "@flatline/catalog-types";

export interface Feed {
  readonly code: string;
  readonly name: string;
  readonly grid: GridZone;
  /** Seconds from the last figure to the reading. */
  readonly age: number;
  /** Past the maximum age of its source: stale, and the engine does not count it. */
  readonly late: boolean;
}

/** How old the last figure was at the reading, and whether its source allows that age. */
export function ageOf(grid: GridZone): { age: number; late: boolean } {
  const age = Number(grid.demand.retrievedAt) - Number(grid.demand.observedAt);
  const limit = WITNESS_REGISTRY.find((e) => e.id === grid.demand.sourceId[0])?.maxAgeSeconds;
  return { age, late: limit !== undefined && age > limit };
}

export const NO_REFERENCE = "No usual level yet: not enough hours to compare with.";
/** "25 min", "2 h 43 min". */
const span = (seconds: number): string => {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
export const lateNote = (age: number, language: Language = "en"): string =>
  translator(language)("Recorded {age} before this check.", { age: span(age) });
