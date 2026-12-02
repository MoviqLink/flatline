/**
 * The slot ring and the same-day window as state (Piece 1): how a finished slot becomes one
 * `SlotWeek`, how it enters the ring, and how the Episode freeze keeps both unchanged
 * (Requirement 11.10). Pure: every function returns new values.
 */
import { mad, median } from "../stats/median.js";
import type { DetectorSettings } from "../types/settings.js";
import type { SlotRing, SlotWeek } from "../types/slot.js";
import type { SameDayWindow, WindowPoint } from "./same-day.js";

/** One Bin of a finished slot. `silent` is present for a Device_Family only. */
export interface SlotBin {
  readonly value: number | null;
  readonly silent?: number;
}

/**
 * Summarise the Bins of one finished slot as a `SlotWeek`, or null when fewer than
 * `min(sameDayMinBins, binsInSlot)` of them hold a value (the week is absent, not zero).
 * A Device_Family divides its devices by that week's Fleet_Drift (`fleetDrift`, positive).
 */
export function summariseSlot(
  bins: readonly SlotBin[],
  binsInSlot: number,
  settings: DetectorSettings,
  fleetDrift = 1,
): SlotWeek | null {
  const held = bins.filter((b) => b.value !== null && Number.isFinite(b.value));
  if (held.length < Math.min(settings.sameDayMinBins, binsInSlot)) return null;
  const values = held.map((b) => b.value as number);
  const device = held.every((b) => b.silent !== undefined);
  if (!device)
    return {
      c: median(values) as number,
      h: mad(values) as number,
      silent: null,
      devicesSum: null,
    };
  const silent = held.reduce((a, b) => a + (b.silent ?? 0), 0);
  const c = (median(values) as number) / fleetDrift;
  if (binsInSlot === 1) return { c, h: null, silent, devicesSum: null };
  return { c, h: null, silent, devicesSum: values.reduce((a, b) => a + b, 0) };
}

/**
 * Add a finished week to the ring, most recent last, keeping `baselineWeeksMax`. While an
 * Episode is open the ring is returned unchanged: an outage is never learnt as normal.
 */
export function pushWeek(
  ring: SlotRing | undefined,
  week: SlotWeek | null,
  episodeOpen: boolean,
  settings: DetectorSettings,
): SlotRing {
  const weeks = ring?.weeks ?? [];
  if (episodeOpen || week === null) return { weeks };
  return { weeks: [...weeks, week].slice(-settings.baselineWeeksMax) };
}

/**
 * Slide the same-day window by one point, dropping what lies before `point.t + window.from`.
 * While an Episode is open the window does not slide and is returned unchanged.
 */
export function slideWindow(
  points: readonly WindowPoint[],
  point: WindowPoint,
  window: SameDayWindow,
  episodeOpen: boolean,
): readonly WindowPoint[] {
  if (episodeOpen) return points;
  return [...points, point].filter((p) => p.t >= point.t + window.from);
}
