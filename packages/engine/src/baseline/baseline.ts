/**
 * Piece 1: Baseline. A Family's own normal in its own Zone, by slot of the week, with the kind
 * of baseline and the number of earlier weeks behind it. Pure; no history is ever invented.
 *
 * Hour_Of_Week_Baseline (weeks >= baselineMinWeeks):
 *   m = median(c); s_between = 1.4826 × MAD(c); s_within = 1.4826 × median(h);
 *   s = sqrt((widen(w) × s_between)² + s_within²); widen(w) = sqrt((1 + π/2w) / (1 + π/2W)).
 * Same_Day_Baseline (fewer weeks): median and 1.4826 × MAD of the window before the judged Bin.
 */
import { mad, median } from "../stats/median.js";
import type { DetectorSettings } from "../types/settings.js";
import type { BaselineKind } from "../types/zone-result.js";
import type { SlotWeek } from "../types/slot.js";

/** `1 / Φ⁻¹(3/4)`: makes the MAD an estimate of the standard deviation of normal data. */
export const MAD_TO_SIGMA = 1.4826;

export interface Baseline {
  readonly kind: BaselineKind;
  /** Earlier weeks behind it; 0 for a same-day baseline. */
  readonly weeks: number;
  /** Level: the median level. Device: the median devices per Bin (before Fleet_Drift). */
  readonly median: number;
  /** Baseline_Spread in the unit of the signal; 0 means "no spread". */
  readonly spread: number;
  readonly noSpread: boolean;
  /** True when fewer than `baselineWeeksMax` weeks stand behind it. */
  readonly widened: boolean;
  /** Device Families: pooled silence rate `(Σ silent + 0.5) / (Σ devices + 1)`; else null. */
  readonly p0: number | null;
  /** Device Families: devices expected, `median × fleetDrift` (same-day: the median). */
  readonly expected: number | null;
}

export type BaselineOutcome =
  | { readonly status: "ok"; readonly baseline: Baseline }
  | { readonly status: "no_baseline" }
  | { readonly status: "baseline_too_short"; readonly bins: number };

/** Jeffreys estimate of a device's normal silence rate; never floored by hand (Req. 13.15). */
export function pooledSilenceRate(silent: number, devices: number): number {
  return (silent + 0.5) / (devices + 1);
}

/** Widening of the between-week spread with fewer than `baselineWeeksMax` weeks: 1 at W. */
export function widen(weeks: number, settings: DetectorSettings): number {
  const at = (w: number): number => 1 + Math.PI / (2 * w);
  return Math.sqrt(at(weeks) / at(settings.baselineWeeksMax));
}

function orZero(x: number | null): number {
  return x ?? 0;
}

/**
 * The Hour_Of_Week_Baseline of one slot from its ring, or null when fewer than
 * `baselineMinWeeks` weeks exist (the caller then falls back to the same day). At most the last
 * `baselineWeeksMax` weeks are used. `fleetDrift` scales the devices expected now.
 */
export function hourOfWeekBaseline(
  weeks: readonly SlotWeek[],
  settings: DetectorSettings,
  fleetDrift = 1,
): Baseline | null {
  const used = weeks.slice(-settings.baselineWeeksMax);
  const w = used.length;
  if (w < settings.baselineMinWeeks) return null;
  const centres = used.map((x) => x.c);
  const m = orZero(median(centres));
  const between = MAD_TO_SIGMA * orZero(mad(centres)) * widen(w, settings);
  const hs = used.map((x) => x.h).filter((h): h is number => h !== null);
  const within = hs.length === 0 ? 0 : MAD_TO_SIGMA * orZero(median(hs));
  const spread = Math.sqrt(between * between + within * within);
  const device = used.every((x) => x.silent !== null);
  let silent = 0;
  let devices = 0;
  for (const x of used) {
    silent += x.silent ?? 0;
    devices += x.devicesSum ?? x.c;
  }
  return {
    kind: "hour_of_week",
    weeks: w,
    median: m,
    spread,
    noSpread: spread === 0,
    widened: w < settings.baselineWeeksMax,
    p0: device ? pooledSilenceRate(silent, devices) : null,
    expected: device ? m * fleetDrift : null,
  };
}
