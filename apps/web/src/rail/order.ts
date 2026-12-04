// Pure rail logic: Hatched_Zone predicate, Level words, snapshot and ordering.
import type { ReplayBundle, Zone, ZoneResult } from "@flatline/catalog-types";
import { localNumeral, translator, type Language } from "../i18n/translate.js";
import { WARMING_UP_TEXT, isWarmingUp } from "../timebar/replay-start.js";

export type Level = ZoneResult["level"];

const SIX_HOURS = 6 * 3600;
const LEVEL_RANK: Readonly<Record<Level, number>> = { confirmed: 0, watch: 1, none: 2 };

/** A zone is hatched with no result for the bin, no usable witness, or a note. */
export function isHatched(result: ZoneResult | undefined): boolean {
  if (result === undefined) return true;
  return result.witnesses.used.length === 0 || result.note !== null;
}

/** "Quiet" is the word for level none, and only for a zone that is not hatched. */
export function levelWord(level: Level): string {
  if (level === "confirmed") return "Confirmed";
  if (level === "watch") return "Watch";
  return "Quiet";
}

export function hatchedText(note: string | null | undefined, warmingUp = false): string {
  if (note === "No witnesses here") return warmingUp ? WARMING_UP_TEXT : "No witnesses here";
  return "No data";
}

export interface TracePoint {
  readonly t: number;
  readonly value: number;
}

export interface Trace {
  readonly points: readonly TracePoint[];
  readonly summary: string;
}

export interface RailSnapshot {
  readonly zone: Zone;
  readonly hatched: boolean;
  /** null when hatched. */
  readonly level: Level | null;
  /** null when hatched: no probability is shown for a hatched zone. */
  readonly probability: number | null;
  /** The word shown: a Level word, or the hatched text. Never "Quiet" for a hatched zone. */
  readonly word: string;
  /** Empty when hatched. */
  readonly trace: Trace;
}

const EMPTY_TRACE: Trace = { points: [], summary: "No trace available." };

/** Real-time bins that exist, at most six hours back from `bin`. Never reads hindsight. */
export function lastSixHours(
  bundle: ReplayBundle,
  zone: Zone,
  bin: number,
  language: Language = "en",
): Trace {
  const t = translator(language);
  const byBin = bundle.results[zone] ?? {};
  const points: TracePoint[] = [];
  for (const t of bundle.bins) {
    if (t > bin || t < bin - SIX_HOURS) continue;
    const r = byBin[String(t)];
    if (r !== undefined) points.push({ t, value: r.pOutage.value });
  }
  if (points.length === 0) return { points: [], summary: t(EMPTY_TRACE.summary) };
  const first = points[0] as TracePoint;
  const last = points[points.length - 1] as TracePoint;
  const low = Math.min(...points.map((p) => p.value));
  const f = (v: number): string => localNumeral(language, v.toFixed(2));
  return {
    points,
    summary: t(
      "Probability of an outage over the last six hours: first {first}, last {last}, lowest {low}.",
      {
        first: f(first.value),
        last: f(last.value),
        low: f(low),
      },
    ),
  };
}

export function buildRailSnapshot(
  bundle: ReplayBundle,
  bin: number,
  language: Language = "en",
): RailSnapshot[] {
  return bundle.zones.map((zone) => {
    const result = bundle.results[zone]?.[String(bin)];
    if (result === undefined || isHatched(result)) {
      return {
        zone,
        hatched: true,
        level: null,
        probability: null,
        word: hatchedText(result?.note, isWarmingUp(bundle, zone, bin)),
        trace: EMPTY_TRACE,
      };
    }
    return {
      zone,
      hatched: false,
      level: result.level,
      probability: result.pOutage.value,
      word: levelWord(result.level),
      trace: lastSixHours(bundle, zone, bin, language),
    };
  });
}

function compareCodes(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Total order: independent of the input order. */
export function orderRail(snapshots: readonly RailSnapshot[]): RailSnapshot[] {
  return [...snapshots].sort((a, b) => {
    if (a.hatched !== b.hatched) return a.hatched ? 1 : -1;
    if (!a.hatched && !b.hatched) {
      const la = LEVEL_RANK[a.level as Level];
      const lb = LEVEL_RANK[b.level as Level];
      if (la !== lb) return la - lb;
      const pa = a.probability as number;
      const pb = b.probability as number;
      if (pa !== pb) return pb - pa;
    }
    return compareCodes(a.zone, b.zone);
  });
}

/** True when the zone has no shape in the country file. */
export function shapeMissing(
  zone: Zone,
  countryCodes: ReadonlySet<string> | readonly string[],
): boolean {
  const set = countryCodes instanceof Set ? countryCodes : new Set(countryCodes);
  return !set.has(zone);
}
