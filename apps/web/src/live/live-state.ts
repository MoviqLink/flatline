// The pure view of the live reading: fresh, stale or absent. `now` is passed in, never read.
import { countryDevices } from "./country-devices.js";
import { zoneName } from "../copy/zone-name.js";
import { translator, type Language } from "../i18n/translate.js";
import type { StateFile, StateLevel } from "@flatline/catalog-types";
import type { LoadLiveResult } from "../data/live-age.js";
import {
  NO_LIVE_SENTENCE,
  STALE_SENTENCE,
  freshPill,
  readingLabel,
  freshHeroSentence,
} from "./live-words.js";

export type LiveFreshness = "fresh" | "stale" | "absent";
export type PillKind = "quiet" | "partial" | "watch" | "confirmed" | "stale" | "not_live";

export interface ZoneRow {
  readonly code: string;
  readonly name: string;
  readonly level: StateLevel;
  readonly darkShare: number | null;
  readonly probability: number | null;
  readonly devices: { readonly reported: number; readonly expected: number } | null;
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

export function silentShare(row: Pick<ZoneRow, "devices">): number | null {
  const d = row.devices;
  return d === null || d.expected <= 0 ? null : Math.max(0, d.expected - d.reported) / d.expected;
}

/** Levels above normal first, the likeliest first; quiet zones by their silent devices, then A to Z. */
export function zoneRows(state: StateFile, greyed: boolean, language: Language = "en"): ZoneRow[] {
  const quiet = (r: ZoneRow): boolean => r.level === "none" || r.level === "no_reading";
  return Object.entries(state.zones)
    .map(([code, z]) => ({
      code,
      name: zoneName(code, language, z.name),
      level: z.level,
      darkShare: z.darkShare?.value ?? null,
      probability: z.probability?.value ?? null,
      devices: countryDevices(state, code).totals,
      greyed,
    }))
    .sort(
      (a, b) =>
        RANK[a.level] - RANK[b.level] ||
        (quiet(a) ? 0 : (b.probability ?? 0) - (a.probability ?? 0)) ||
        (silentShare(b) ?? 0) - (silentShare(a) ?? 0) ||
        a.name.localeCompare(b.name, language === "es" ? "es" : undefined),
    );
}

export function liveView(
  result: LoadLiveResult<StateFile> | null,
  now: number,
  language: Language = "en",
): LiveView {
  const t = translator(language);
  const absent =
    language === "en"
      ? ABSENT_VIEW
      : {
          ...ABSENT_VIEW,
          pill: { ...ABSENT_VIEW.pill, text: t("NOT LIVE") },
          heroLabel: t("NOT LIVE"),
          heroSentence: t(NO_LIVE_SENTENCE),
        };
  if (result === null) return absent;
  if (!result.ok && result.status !== "stale")
    return { ...absent, failed: result.status !== "absent" };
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
  const zones = zoneRows(state, stale, language);
  const base = { failed: false, generatedAt, ageSeconds, counters, zones } as const;
  if (stale) {
    return {
      ...base,
      freshness: "stale",
      pill: { kind: "stale", text: t("Update pending") },
      heroLabel: t("Update pending"),
      heroSentence: t(STALE_SENTENCE),
    };
  }
  const pill = freshPill(by, counters.noReading, t);
  return {
    ...base,
    freshness: "fresh",
    pill,
    heroLabel: readingLabel(generatedAt, ageSeconds, language),
    heroSentence: freshHeroSentence(state, language, pill.kind === "not_live"),
  };
}
