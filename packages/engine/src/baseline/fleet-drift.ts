/**
 * Piece 2: fleet drift (Requirement 11.9, 11.10). One exponentially weighted moving average of
 * the size of a Device_Family in a Zone. Pure: the previous value, the new size and the
 * settings are arguments.
 */
import type { DetectorSettings } from "../types/settings.js";
import { BIN_SECONDS } from "./slot.js";

const WEEK_SECONDS = 604_800;

/** Bins in one week: 2016. */
export const BINS_PER_WEEK = WEEK_SECONDS / BIN_SECONDS;

/** `λ = 1 - 2^(-1 / (halfLifeWeeks × 2016))`: the share of a size change followed per Bin. */
export function driftRate(settings: DetectorSettings): number {
  return 1 - 2 ** (-1 / (settings.fleetDriftHalfLifeWeeks * BINS_PER_WEEK));
}

/**
 * One Bin of the average. The first Bin (`previous` null) sets `F = S`. While an Episode is
 * open the value is left unchanged, so an outage is never learnt as a smaller fleet. A frozen
 * drift with no value yet stays null.
 */
export function updateFleetDrift(
  previous: number | null,
  size: number,
  settings: DetectorSettings,
  episodeOpen: boolean,
): number | null {
  if (episodeOpen) return previous;
  if (previous === null) return size;
  return previous + driftRate(settings) * (size - previous);
}

/**
 * A weekly value stored divided by the drift of its Bin, so the baseline follows the fleet
 * and not the calendar. With no drift value yet the value is returned as it is.
 */
export function divideByDrift(value: number, drift: number | null): number {
  return drift === null || drift === 0 ? value : value / drift;
}

/** The expected value for now: a stored, drift-free value times the current drift. */
export function multiplyByDrift(value: number, drift: number | null): number {
  return drift === null ? value : value * drift;
}
