/**
 * Choose the baseline of one Family, Zone and Bin (Requirement 11.1, 11.4, 11.6, 11.10): the
 * Hour_Of_Week_Baseline when two earlier weeks exist, else the Same_Day_Baseline, with the kind
 * and the number of weeks in the output. While an Episode is open the baseline of the opening
 * Bin is reused (`frozen`), so a falling signal never drags its own baseline down.
 */
import type { DetectorSettings } from "../types/settings.js";
import type { SlotRing } from "../types/slot.js";
import { hourOfWeekBaseline, type BaselineOutcome } from "./baseline.js";
import { sameDayBaseline, type SameDayWindow, type WindowPoint } from "./same-day.js";

export interface ResolveInput {
  /** The slot ring of this Bin's slot, or undefined when the slot has no history. */
  readonly ring: SlotRing | undefined;
  /** The same-day window state (points before `t`). */
  readonly points: readonly WindowPoint[];
  /** Null for a Family with no same-day window defined. */
  readonly window: SameDayWindow | null;
  /** Start of the Bin being judged. */
  readonly t: number;
  /** The Episode flag of the Zone. */
  readonly episodeOpen: boolean;
  /** The baseline taken at the opening Bin; used while `episodeOpen`. */
  readonly frozen: BaselineOutcome | null;
  readonly fleetDrift?: number;
}

export function resolveBaseline(input: ResolveInput, settings: DetectorSettings): BaselineOutcome {
  if (input.episodeOpen && input.frozen !== null) return input.frozen;
  const hour = hourOfWeekBaseline(input.ring?.weeks ?? [], settings, input.fleetDrift ?? 1);
  if (hour !== null) return { status: "ok", baseline: hour };
  if (input.window === null) return { status: "no_baseline" };
  return sameDayBaseline(input.points, input.t, input.window, settings);
}
