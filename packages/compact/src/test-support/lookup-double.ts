import type { ZoneResult } from "@flatline/engine";
import type { Lookup, Origin } from "../lookup.js";

export interface DoubleEntry {
  readonly result: ZoneResult;
  readonly origin?: Origin;
  readonly credits?: readonly string[];
}

/**
 * In-memory Lookup for tests. Zones with an open episode are read from the results, in the order
 * of the entries. Not a production implementation: the gateway supplies the real ones.
 */
export function makeLookup(entries: Readonly<Record<string, DoubleEntry>>): Lookup {
  return {
    resultFor: (zone) => {
      const e = entries[zone];
      return e === undefined ? null : { result: e.result, origin: e.origin ?? "live" };
    },
    openZones: () =>
      Object.entries(entries)
        .filter(([, e]) => e.result.episode.open)
        .map(([zone]) => zone),
    creditLinesFor: (zone) => entries[zone]?.credits ?? [],
  };
}
