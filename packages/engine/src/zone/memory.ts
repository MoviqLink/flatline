/**
 * Steps 4 and 5 of one update: push the bin's value onto its baseline memory and resolve the
 * baseline of the bin (Requirements 11, 43). Pure; every function returns new values.
 *
 * A bin joins the slot being filled (`pending`). When a bin of another slot arrives, the finished
 * slot becomes one `SlotWeek` of the ring of its slot of the week. The same-day window slides by
 * one point. While an Episode is open at the start of the bin nothing is pushed, so an outage is
 * never learnt as normal.
 */
import type { BaselineOutcome } from "../baseline/baseline.js";
import { resolveBaseline } from "../baseline/resolve.js";
import { pushWeek, slideWindow, summariseSlot } from "../baseline/ring.js";
import type { SlotBin } from "../baseline/ring.js";
import { sameDayWindowFor } from "../baseline/same-day.js";
import type { WindowPoint } from "../baseline/same-day.js";
import { binsPerSlot, slotOf } from "../baseline/slot.js";
import type { DetectorSettings } from "../types/settings.js";
import type { Bin } from "../types/witness.js";
import type { MemoryState } from "./types.js";

export const EMPTY_MEMORY: MemoryState = { slots: {}, sameDayWindow: [], pending: null };

/** One bin of a signal: `silent` is present for a device Family only. */
export interface BinPoint {
  readonly value: number | null;
  readonly silent?: number;
}

/** Start of the slot that holds `bin`; slots are aligned to Monday 00:00 UTC, a multiple of them. */
function slotStartOf(bin: Bin, slotSeconds: number): number {
  return bin - (bin % slotSeconds);
}

/** Step 4. Returns the memory unchanged while an Episode is open at the start of the bin. */
export function pushBin(
  memory: MemoryState,
  family: string,
  bin: Bin,
  point: BinPoint,
  slotSeconds: number,
  fleetDrift: number | null,
  episodeOpen: boolean,
  settings: DetectorSettings,
): MemoryState {
  if (episodeOpen) return memory;
  const start = slotStartOf(bin, slotSeconds);
  let slots = memory.slots;
  let bins: readonly SlotBin[] = memory.pending?.bins ?? [];
  if (memory.pending !== null && memory.pending.slotStart !== start) {
    let week = summariseSlot(
      memory.pending.bins,
      binsPerSlot(slotSeconds),
      settings,
      fleetDrift ?? 1,
    );
    // A one-bin slot of a device Family has no `devicesSum`, and the baseline would then read the
    // devices divided by the Fleet_Drift as a count of devices, so `p0` could pass 1. Keep the raw count.
    const raw = memory.pending.bins.find((b) => b.value !== null)?.value ?? null;
    if (week !== null && week.silent !== null && week.devicesSum === null && raw !== null) {
      week = { ...week, devicesSum: raw };
    }
    const key = String(slotOf(memory.pending.slotStart, slotSeconds));
    if (week !== null) slots = { ...slots, [key]: pushWeek(slots[key], week, false, settings) };
    bins = [];
  }
  const slotBin: SlotBin =
    point.silent === undefined
      ? { value: point.value }
      : { value: point.value, silent: point.silent };
  const window = sameDayWindowFor(family);
  const wp: WindowPoint | null =
    point.value === null
      ? null
      : point.silent === undefined
        ? { t: bin, v: point.value }
        : { t: bin, v: point.value, silent: point.silent };
  const sameDayWindow =
    window === null || wp === null
      ? memory.sameDayWindow
      : slideWindow(memory.sameDayWindow, wp, window, false);
  return { slots, sameDayWindow, pending: { slotStart: start, bins: [...bins, slotBin] } };
}

/** Step 5: the baseline of this bin, from the memory as of step 4, or the frozen one. */
export function baselineFor(
  memory: MemoryState,
  family: string,
  key: string,
  bin: Bin,
  slotSeconds: number,
  episodeOpen: boolean,
  frozen: Readonly<Record<string, BaselineOutcome>> | null,
  fleetDrift: number | null,
  settings: DetectorSettings,
): BaselineOutcome {
  return resolveBaseline(
    {
      ring: memory.slots[String(slotOf(bin, slotSeconds))],
      points: memory.sameDayWindow,
      window: sameDayWindowFor(family),
      t: bin,
      episodeOpen,
      frozen: frozen?.[key] ?? null,
      fleetDrift: fleetDrift ?? 1,
    },
    settings,
  );
}
