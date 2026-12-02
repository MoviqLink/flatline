import {
  compareStrings,
  controlStatistic,
  meetsRow,
  SETTINGS_ROW_KEYS,
  type ControlQuantiles,
  type SettingsRowKey,
} from "./control.js";
import { probeStatistic, type DownEvent } from "./probe.js";
import { SECONDS_BEFORE_ONSET } from "./round.js";

/**
 * Earlier-week reference statistics (Requirement 38, `reference/METHOD.md` "Earlier-week
 * controls"). The probe statistic is run once per zone with the onset moved back by whole weeks.
 * An Earlier_Week_Zone is not a Control_Zone of Requirement 7: it includes the countries affected
 * in the event, and nothing here receives both sets.
 */

/** A country is a zone of an earlier week when it has at least this many Connected probes. */
const MIN_CONNECTED_PROBES = 10; // METHOD.md: "at least 10 probes with status Connected"
const SECONDS_PER_WEEK = 7 * 86400;
const ZONE_HOURS_PER_WINDOW = 8;

export type WeekOffset = 1 | 2 | 3;

export interface EarlierWeekZoneInput {
  /** ISO 3166-1 alpha-2. */
  readonly cc: string;
  /** Connected probes of this country in the archive of that day. */
  readonly probesConnected: number;
  readonly downEvents: readonly DownEvent[];
  /** The country is listed for the event in `reference/events.json`. */
  readonly affectedInEvent: boolean;
}

export interface EarlierWeekZone {
  readonly event: string;
  readonly week: WeekOffset;
  readonly cc: string;
  readonly affectedInEvent: boolean;
  readonly probesConnected: number;
  readonly peakDisconnected20min: number;
  /** Never null here, because `probesConnected >= 10`. */
  readonly peakShare: number | null;
  readonly operatorsInPeak: number;
  readonly peakWindowStartUtc: number;
  /** Start of the 8-hour window of this zone: `onset - K x 7 d - 5 h`. */
  readonly windowStartUtc: number;
}

/**
 * Zones of one earlier-week window, ordered by country code ascending. Countries with fewer than
 * 10 Connected probes are dropped, then the probe statistic runs with `onset - week x 7 d`.
 */
export function earlierWeekZones(
  event: string,
  week: WeekOffset,
  onset: number,
  zones: readonly EarlierWeekZoneInput[],
): readonly EarlierWeekZone[] {
  const weekOnset = onset - week * SECONDS_PER_WEEK;
  return zones
    .filter((z) => z.probesConnected >= MIN_CONNECTED_PROBES)
    .map((z): EarlierWeekZone => {
      const p = probeStatistic(z.downEvents, z.probesConnected, weekOnset);
      return {
        event,
        week,
        cc: z.cc,
        affectedInEvent: z.affectedInEvent,
        probesConnected: z.probesConnected,
        peakDisconnected20min: p.peakDisconnected20min,
        peakShare: p.peakShare,
        operatorsInPeak: p.operatorsInPeak,
        peakWindowStartUtc: p.peakWindowStartUtc,
        windowStartUtc: weekOnset - SECONDS_BEFORE_ONSET,
      };
    })
    .sort((a, b) => compareStrings(a.cc, b.cc));
}

export interface EarlierWeekSettingsRow extends SettingsRowKey {
  /** Zones meeting all three conditions. */
  readonly falseAlarms: number;
  /** Of those, the zones that are affected countries of the event of their window. */
  readonly ofWhichInAffectedCountries: number;
}

export interface EarlierWeekWindow {
  readonly event: string;
  readonly week: WeekOffset;
  readonly windowStartUtc: number;
  readonly windowEndUtc: number;
  readonly zones: number;
  readonly zoneHours: number;
}

export interface EarlierWeeksSummary {
  /** Zones over all events and weeks. */
  readonly windows: number;
  /** `windows x 8`. */
  readonly zoneHours: number;
  readonly weeks: readonly EarlierWeekWindow[];
  /** `null` when there is no zone. */
  readonly peakShareQuantiles: ControlQuantiles | null;
  readonly settings: readonly EarlierWeekSettingsRow[];
  readonly affectedCountriesInEarlierWeeks: readonly EarlierWeekZone[];
  readonly highestPeaks: readonly EarlierWeekZone[];
}

const HIGHEST_PEAKS = 25;
const WINDOW_SECONDS = 8 * 3600;

/** Share before rounding, for ordering: two zones with the same printed share are not tied. */
function exactShare(z: EarlierWeekZone): number {
  return z.probesConnected > 0 ? z.peakDisconnected20min / z.probesConnected : -1;
}

function byEventWeekCc(rank: (event: string) => number) {
  return (a: EarlierWeekZone, b: EarlierWeekZone): number =>
    rank(a.event) - rank(b.event) ||
    compareStrings(a.event, b.event) ||
    a.week - b.week ||
    compareStrings(a.cc, b.cc);
}

/**
 * Fold over the flat list of zones. The result does not depend on the order of `zones`.
 *
 * `eventOrder` is the order in which events are listed in `weeks` and
 * `affectedCountriesInEarlierWeeks` (the order of `reference/events.json`); events it does not
 * name follow in code-point order. Without it every event is in code-point order. `highestPeaks`
 * always breaks ties by the code-point order of the event, as `METHOD.md` says.
 */
export function earlierWeeksSummary(
  zones: readonly EarlierWeekZone[],
  eventOrder: readonly string[] = [],
): EarlierWeeksSummary {
  const rank = (event: string): number => {
    const i = eventOrder.indexOf(event);
    return i < 0 ? eventOrder.length : i;
  };
  const windows = new Map<string, EarlierWeekWindow>();
  for (const z of zones) {
    const key = `${z.event}\u0000${z.week}`;
    const w = windows.get(key);
    const count = (w?.zones ?? 0) + 1;
    // Every zone of a window carries the same start; the earliest is taken so that the fold does
    // not depend on the order of the zones even for inconsistent input.
    const windowStartUtc = Math.min(w?.windowStartUtc ?? z.windowStartUtc, z.windowStartUtc);
    windows.set(key, {
      event: z.event,
      week: z.week,
      windowStartUtc,
      windowEndUtc: windowStartUtc + WINDOW_SECONDS,
      zones: count,
      zoneHours: count * ZONE_HOURS_PER_WINDOW,
    });
  }
  const weeks = [...windows.values()].sort(
    (a, b) => rank(a.event) - rank(b.event) || compareStrings(a.event, b.event) || a.week - b.week,
  );
  const shares = zones.flatMap((z) => (z.peakShare === null ? [] : [z.peakShare]));
  return {
    windows: zones.length,
    zoneHours: zones.length * ZONE_HOURS_PER_WINDOW,
    weeks,
    peakShareQuantiles: controlStatistic(shares),
    settings: SETTINGS_ROW_KEYS.map((row) => {
      const met = zones.filter((z) => meetsRow(z, row));
      return {
        ...row,
        falseAlarms: met.length,
        ofWhichInAffectedCountries: met.filter((z) => z.affectedInEvent).length,
      };
    }),
    affectedCountriesInEarlierWeeks: zones
      .filter((z) => z.affectedInEvent)
      .sort(byEventWeekCc(rank)),
    highestPeaks: [...zones]
      .sort(
        (a, b) =>
          exactShare(b) - exactShare(a) ||
          compareStrings(a.event, b.event) ||
          a.week - b.week ||
          compareStrings(a.cc, b.cc),
      )
      .slice(0, HIGHEST_PEAKS),
  };
}
