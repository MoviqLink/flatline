/**
 * The Baseline_Slot: the position of a Bin in the week, counted in UTC from Monday 00:00
 * (Requirement 43.1). Pure arithmetic on epoch seconds.
 */
import type { DetectorSettings } from "../types/settings.js";

/** Seconds from the epoch (a Thursday, 1970-01-01) to the first Monday, 1970-01-05. */
const FIRST_MONDAY = 345_600;
const WEEK_SECONDS = 604_800;
/** The Bin is five minutes by definition of the engine, not a tunable number. */
export const BIN_SECONDS = 300;

/** `168 × 3600 ÷ slotSeconds`: 168 for one hour, 2016 for 300 s. */
export function slotsPerWeek(slotSeconds: number): number {
  return WEEK_SECONDS / slotSeconds;
}

/** `floor(((t - 345,600) mod 604,800) ÷ slotSeconds)`, in `0 .. slotsPerWeek - 1`. */
export function slotOf(t: number, slotSeconds: number): number {
  const sinceMonday = (((t - FIRST_MONDAY) % WEEK_SECONDS) + WEEK_SECONDS) % WEEK_SECONDS;
  return Math.floor(sinceMonday / slotSeconds);
}

/**
 * The slot length of a Family in seconds: the shorter slot the registry declares for it
 * (`radio` only), else the default of one hour (Requirement 11.14).
 */
export function slotSecondsFor(family: string, settings: DetectorSettings): number {
  return family === "radio" ? settings.baselineSlot.radio : settings.baselineSlot.default;
}

/** Bins in one slot of that length. */
export function binsPerSlot(slotSeconds: number): number {
  return slotSeconds / BIN_SECONDS;
}
