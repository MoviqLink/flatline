// The pure view of the live reading: fresh, stale or absent. `now` is passed in, never read.
import type { StateFile, StateLevel } from "@flatline/catalog-types";
import type { LoadLiveResult } from "../data/live-age.js";
import {
  NO_LIVE_SENTENCE,
  NO_ZONE_SENTENCE,
  STALE_SENTENCE,
  ageText,
  sentenceFor,
} from "./live-words.js";

export type LiveFreshness = "fresh" | "stale" | "absent";
export type PillKind = "quiet" | "watch" | "confirmed" | "stale" | "not_live";

export interface ZoneRow {
  readonly code: string;
  readonly name: string;
  readonly level: StateLevel;
  readonly darkShare: number | null;
  readonly probability: number | null;
  /** True when the reading is stale: the level is shown grey and never as current. */
  readonly greyed: boolean;
}

export interface LiveView {
  readonly freshness: LiveFreshness;
  /** The file could not be read (invalid or unreachable), as opposed to not being there. */
  readonly failed: boolean;
  readonly generatedAt: number | null;
  readonly ageSeconds: number | null;
  readonly pill: { readonly kind: PillKind; readonly text: string };
  readonly heroLabel: string;
  readonly heroSentence: string;
  readonly counters: {
    readonly watched: number;
    readonly confirmed: number;
    readonly onWatch: number;
    readonly noReading: number;
  } | null;
  readonly zones: readonly ZoneRow[];
}

const RANK: Readonly<Record<StateLevel, number>> = {
  confirmed: 0,
  watch: 1,
  none: 2,
  no_reading: 3,
};

export const ABSENT_VIEW: LiveView = {
  freshness: "absent",
  failed: false,
  generatedAt: null,
  ageSeconds: null,
  pill: { kind: "not_live", text: "NOT LIVE" },
  heroLabel: "NOT LIVE",
  heroSentence: NO_LIVE_SENTENCE,
  counters: null,
  zones: [],
};

export function zoneRows(state: StateFile, greyed: boolean): ZoneRow[] {
  return Object.entries(state.zones)
    .map(([code, z]) => ({
      code,
      name: z.name,
      level: z.level,
      darkShare: z.darkShare?.value ?? null,
      probability: z.probability?.value ?? null,
      greyed,
    }))
    .sort(
      (a, b) =>
        RANK[a.level] - RANK[b.level] ||
        (b.probability ?? 0) - (a.probability ?? 0) ||
        a.name.localeCompare(b.name),
    );
}

export function liveView(result: LoadLiveResult<StateFile> | null, now: number): LiveView {
  if (result === null) return ABSENT_VIEW;
  if (!result.ok && result.status !== "stale") {
    return { ...ABSENT_VIEW, failed: result.status !== "absent" };
  }
  const state = result.value;
  const generatedAt = Date.parse(state.reading.generatedAt) / 1000;
  const ageSeconds = now - generatedAt;
  const stale = !result.ok || !(ageSeconds <= state.reading.staleAfterSeconds);
  const by = state.reading.zonesByLevel;
  const counters = {
    watched: state.reading.zonesWatched,
    confirmed: by.confirmed,
    onWatch: by.watch,
    noReading: state.reading.zonesNoReading,
  };
  const zones = zoneRows(state, stale);
  const base = { failed: false, generatedAt, ageSeconds, counters, zones } as const;
  if (stale) {
    return {
      ...base,
      freshness: "stale",
      pill: { kind: "stale", text: "READING STALE" },
      heroLabel: "READING STALE",
      heroSentence: STALE_SENTENCE,
    };
  }
  const ref = (level: StateLevel) =>
    Object.values(state.zones)
      .filter((z) => z.level === level)
      .sort((a, b) => (b.probability?.value ?? 0) - (a.probability?.value ?? 0))
      .map((z) => ({ name: z.name, kind: z.kind?.value ?? null }));
  const pill =
    by.confirmed > 0
      ? { kind: "confirmed" as const, text: `${by.confirmed} CONFIRMED` }
      : by.watch > 0
        ? { kind: "watch" as const, text: `${by.watch} ON WATCH` }
        : by.none > 0
          ? { kind: "quiet" as const, text: "ALL QUIET" }
          : { kind: "not_live" as const, text: "NOT LIVE" };
  const quietButEmpty = by.confirmed === 0 && by.watch === 0 && by.none === 0;
  return {
    ...base,
    freshness: "fresh",
    pill,
    heroLabel: `LIVE READING · UPDATED ${ageText(ageSeconds).toUpperCase()}`,
    heroSentence: quietButEmpty ? NO_ZONE_SENTENCE : sentenceFor(ref("confirmed"), ref("watch")),
  };
}
