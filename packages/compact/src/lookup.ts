import type { ZoneResult } from "@flatline/engine";

/** Where an answer came from. A non-live origin puts a Replay_Mark in the line. */
export type Origin = "live" | "recorded" | "simulation";

/** What the Answerer reads. The package defines it and has no implementation. */
export interface Lookup {
  /** The result of a zone with the origin it came from, or null when there is none. */
  resultFor(zone: string): { readonly result: ZoneResult; readonly origin: Origin } | null;
  /**
   * Lines a source already published for a zone, when it publishes them (the state file of the
   * live reading does). When this member exists, a zone query relays these lines and does not
   * rebuild one from a result. Null means the source holds no such zone. Replay sources omit it.
   */
  publishedLines?(
    zone: string,
  ): { readonly line: string | null; readonly lineShort: string | null } | null;
  /** Zones with an open episode. */
  openZones(): readonly string[];
  /** Credit lines of a zone, as written in docs/SOURCES.md. */
  creditLinesFor(zone: string): readonly string[];
}
