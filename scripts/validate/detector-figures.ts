// Event results and the figures of one detector variant (Requirements 26.2 to 26.5, 26.18). Pure
// functions over the run summaries; nothing here reads a file or the clock.
import type { Kind } from "@flatline/engine";
import type { ZoneResults } from "./detector-campaign.ts";
import type { EventSpec } from "./detector-inputs.ts";
import type { ZoneRunSummary } from "./detector-run.ts";
import type { BaselineGroup, ControlAccounting } from "./control-accounting.ts";

export type HighestLevel = "none" | "watch" | "confirmed";

export const isoMinute = (t: number): string => new Date(t * 1000).toISOString().slice(0, 16) + "Z";

export function baselineGroupOf(s: ZoneRunSummary): BaselineGroup {
  const kinds = Object.values(s.baselineKinds);
  if (kinds.includes("hour_of_week")) return "hour_of_week";
  return kinds.length > 0 ? "same_day" : "none";
}

export interface ZoneDetection {
  readonly zone: string;
  readonly highestLevel: HighestLevel;
  readonly firstWatchUtc: string | null;
  readonly firstConfirmedUtc: string | null;
  /** Seconds from the onset used; negative kept (Requirement 26.3). */
  readonly delaySecondsToWatch: number | null;
  readonly delaySecondsToConfirmed: number | null;
  readonly kindAtFirstConfirmed: Kind | null;
  readonly firstKind: { readonly atUtc: string; readonly kind: Kind } | null;
  readonly blocksAtFirstConfirmed: readonly string[];
  readonly baselineKind: BaselineGroup;
  readonly sources: readonly string[];
  readonly probes: number;
  /** The same two figures read only from the bin of the onset on. */
  readonly fromOnset: {
    readonly delaySecondsToWatch: number | null;
    readonly delaySecondsToConfirmed: number | null;
    readonly kind: Kind | null;
  };
  readonly peakFusedDarkShare: number;
  readonly error: string | null;
}

export interface EventDetection {
  readonly event: string;
  readonly onsetUsed: "verified" | "assumed";
  readonly onsetUtc: string;
  readonly zones: readonly ZoneDetection[];
  readonly watchDetected: boolean;
  readonly confirmedDetected: boolean;
  readonly delaySecondsToWatch: number | "not defined";
  readonly delaySecondsToConfirmed: number | "not defined";
  /** The kind at the first confirmed Bin of the earliest confirmed zone, else undetermined. */
  readonly kind: Kind;
  readonly kindAtUtc: string | null;
  readonly firstNonUndetermined:
    { readonly atUtc: string; readonly kind: Kind } | "undetermined throughout";
  readonly blocksAtFirstConfirmed: readonly string[];
  readonly baselineKind: BaselineGroup;
  readonly hasGridWitness: boolean;
  readonly attributionCalibration: "uncalibrated" | "calibrated";
  readonly peakFusedDarkShare: number;
}

function zoneDetection(z: ZoneResults, variant: string, t0: number): ZoneDetection | null {
  const s = z.byVariant[variant];
  if (s === undefined) return null;
  const delay = (bin: number | null): number | null => (bin === null ? null : bin - t0);
  const from = s.fromOnset;
  return {
    zone: z.zone,
    highestLevel:
      s.firstConfirmedBin !== null ? "confirmed" : s.firstWatchBin !== null ? "watch" : "none",
    firstWatchUtc: s.firstWatchBin === null ? null : isoMinute(s.firstWatchBin),
    firstConfirmedUtc: s.firstConfirmedBin === null ? null : isoMinute(s.firstConfirmedBin),
    delaySecondsToWatch: delay(s.firstWatchBin),
    delaySecondsToConfirmed: delay(s.firstConfirmedBin),
    kindAtFirstConfirmed: s.kindAtFirstConfirmed,
    firstKind:
      s.firstKind === null ? null : { atUtc: isoMinute(s.firstKind.bin), kind: s.firstKind.kind },
    blocksAtFirstConfirmed: s.blocksAtFirstConfirmed,
    baselineKind: baselineGroupOf(s),
    sources: s.sources,
    probes: s.probes,
    fromOnset: {
      delaySecondsToWatch: delay(from?.firstWatchBin ?? null),
      delaySecondsToConfirmed: delay(from?.firstConfirmedBin ?? null),
      kind: from?.kindAtFirstConfirmed ?? null,
    },
    peakFusedDarkShare: s.peakFusedDarkShare,
    error: s.error,
  };
}

const minOf = (xs: readonly (number | null)[]): number | "not defined" => {
  const ys = xs.filter((x): x is number => x !== null);
  return ys.length === 0 ? "not defined" : Math.min(...ys);
};

/** One Event: its Affected_Zones run by the named variant, reduced to the figures of Requirement 26. */
export function eventDetection(
  spec: EventSpec,
  zones: readonly ZoneResults[],
  variant: string,
  hasGridWitness: boolean,
): EventDetection {
  const t0 = spec.verifiedOnset ?? spec.onset;
  const rows = zones.flatMap((z) => {
    const d = zoneDetection(z, variant, t0);
    return d === null ? [] : [d];
  });
  const confirmed = rows
    .filter((r) => r.delaySecondsToConfirmed !== null)
    .sort((a, b) => (a.delaySecondsToConfirmed ?? 0) - (b.delaySecondsToConfirmed ?? 0));
  const first = confirmed[0];
  const kinds = rows
    .flatMap((r) => (r.firstKind === null ? [] : [r.firstKind]))
    .sort((a, b) => (a.atUtc < b.atUtc ? -1 : 1));
  return {
    event: spec.id,
    onsetUsed: spec.verifiedOnset === null ? "assumed" : "verified",
    onsetUtc: isoMinute(t0),
    zones: rows,
    watchDetected: rows.some((r) => r.highestLevel !== "none"),
    confirmedDetected: first !== undefined,
    delaySecondsToWatch: minOf(rows.map((r) => r.delaySecondsToWatch)),
    delaySecondsToConfirmed: minOf(rows.map((r) => r.delaySecondsToConfirmed)),
    kind: first?.kindAtFirstConfirmed ?? "undetermined",
    kindAtUtc: first?.firstConfirmedUtc ?? null,
    firstNonUndetermined: kinds[0] ?? "undetermined throughout",
    blocksAtFirstConfirmed: first?.blocksAtFirstConfirmed ?? [],
    baselineKind: rows[0]?.baselineKind ?? "none",
    hasGridWitness,
    attributionCalibration: "uncalibrated",
    peakFusedDarkShare: Math.max(0, ...rows.map((r) => r.peakFusedDarkShare)),
  };
}

/** The median; the mean of the two central values for an even count; "not defined" when empty. */
export function median(xs: readonly number[]): number | "not defined" {
  if (xs.length === 0) return "not defined";
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

export const medianDelay = (
  events: readonly EventDetection[],
  level: "watch" | "confirmed",
): number | "not defined" =>
  median(
    events.flatMap((e) => {
      const d = level === "watch" ? e.delaySecondsToWatch : e.delaySecondsToConfirmed;
      return d === "not defined" ? [] : [d];
    }),
  );

/**
 * The figures of one variant that the ablation compares. Every value is a number or a string, so
 * two variants are equal exactly when every figure is equal.
 */
export function variantFigures(
  events: readonly EventDetection[],
  accounting: ControlAccounting,
): Readonly<Record<string, number | string>> {
  const confirmedBy = (k: Kind): number =>
    events.filter((e) => e.confirmedDetected && e.kind === k).length;
  const detected = events.filter((e) => e.watchDetected);
  const fa = accounting.falseAlarms;
  return {
    eventsTotal: events.length,
    eventsDetectedAtWatch: detected.length,
    eventsDetectedAtConfirmed: events.filter((e) => e.confirmedDetected).length,
    medianDelaySecondsToWatch: medianDelay(events, "watch"),
    medianDelaySecondsToConfirmed: medianDelay(events, "confirmed"),
    confirmedKindElectrical: confirmedBy("electrical"),
    confirmedKindInternetDisruption: confirmedBy("internet_disruption"),
    confirmedKindUndetermined: confirmedBy("undetermined"),
    eventsWithAKindOtherThanUndetermined: events.filter(
      (e) => e.firstNonUndetermined !== "undetermined throughout",
    ).length,
    medianPeakFusedDarkShare: median(
      detected.map((e) => Math.round(e.peakFusedDarkShare * 1000) / 1000),
    ),
    falseAlarmsWatch: fa.watch.alarms,
    falseAlarmsConfirmed: fa.confirmed.alarms,
    falseAlarmsConfirmedTwoOrMoreBlocks: fa.confirmedTwoOrMoreBlocks.alarms,
    falseBlackoutAlarms: fa.falseBlackoutAlarms,
    controlZoneHours: accounting.measurement.total,
  };
}
