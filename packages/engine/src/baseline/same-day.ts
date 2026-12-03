/**
 * The Same_Day_Baseline (Piece 1): used while fewer than `baselineMinWeeks` earlier weeks exist.
 * The window is the one `reference/METHOD.md` uses for the statistic of that Family, cut before
 * the Bin being judged (Requirement 11.11). Only data that exists is used (Requirement 11.5).
 */
import { mad, median } from "../stats/median.js";
import type { DetectorSettings } from "../types/settings.js";
import {
  MAD_TO_SIGMA,
  pooledSilenceRate,
  type Baseline,
  type BaselineOutcome,
} from "./baseline.js";

/** One Bin of the window: the value (or devices expected) and, for devices, the silent count. */
export interface WindowPoint {
  readonly t: number;
  readonly v: number | null;
  readonly silent?: number;
}

/** Offsets in seconds from the judged Bin `t`; the window is `[t + from, t + to)`. */
export interface SameDayWindow {
  readonly from: number;
  readonly to: number;
}

const HOUR = 3600;
/** `[t - 5 h, t - 30 min)`: IODA, routing, grid, frequency. */
export const OBSERVATORY_WINDOW: SameDayWindow = { from: -5 * HOUR, to: -HOUR / 2 };
/** `[t - 60 min, t)`: citizen sensors and radio. */
export const HEARTBEAT_WINDOW: SameDayWindow = { from: -HOUR, to: 0 };
/** `[t - 5 h, t)`: the pre-onset part of the probe Event_Window. */
export const PROBE_WINDOW: SameDayWindow = { from: -5 * HOUR, to: 0 };

/** The same-day window of a Family (design table), or null for a Family not in the table. */
export function sameDayWindowFor(family: string): SameDayWindow | null {
  if (family === "ripe-atlas-probes") return PROBE_WINDOW;
  if (family === "citizen-sensors" || family === "radio") return HEARTBEAT_WINDOW;
  if (family === "routing" || family === "grid" || family === "grid-frequency") {
    return OBSERVATORY_WINDOW;
  }
  if (family.startsWith("ioda-")) return OBSERVATORY_WINDOW;
  return null;
}

/** The points a window holds: finite values with `t + from <= p.t < min(t + to, t)`. */
export function windowPoints(
  points: readonly WindowPoint[],
  t: number,
  window: SameDayWindow,
): WindowPoint[] {
  const end = Math.min(t + window.to, t);
  return points.filter(
    (p) => p.v !== null && Number.isFinite(p.v) && p.t >= t + window.from && p.t < end,
  );
}

/**
 * Baseline from the window before `t`. No non-null value: "no baseline". Fewer than
 * `sameDayMinBins`: "baseline too short". Otherwise the median and `1.4826 × MAD` of the window
 * A level window (no silent count) also needs its points to cover `sameDayMinCoverage` of the
 * window, else "baseline too short" (a few consecutive points measure the instrument).
 * (no widening: a same-day baseline has no weeks to widen by), kind `same_day`, weeks 0.
 * When every point carries a silent count it is a device window and `p0` is pooled.
 */
export function sameDayBaseline(
  points: readonly WindowPoint[],
  t: number,
  window: SameDayWindow,
  settings: DetectorSettings,
): BaselineOutcome {
  const inside = windowPoints(points, t, window);
  if (inside.length === 0) return { status: "no_baseline" };
  if (inside.length < settings.sameDayMinBins) {
    return { status: "baseline_too_short", bins: inside.length };
  }
  if (
    inside.every((p) => p.silent === undefined) &&
    coverage(inside, t, window) < settings.sameDayMinCoverage
  ) {
    return { status: "baseline_too_short", bins: inside.length };
  }
  const values = inside.map((p) => p.v as number);
  const m = median(values) as number;
  const spread = MAD_TO_SIGMA * (mad(values) as number);
  const device = inside.every((p) => p.silent !== undefined);
  const baseline: Baseline = {
    kind: "same_day",
    weeks: 0,
    median: m,
    spread,
    noSpread: spread === 0,
    widened: false,
    p0: device ? pooledSilenceRate(sum(inside.map((p) => p.silent ?? 0)), sum(values)) : null,
    expected: device ? m : null,
  };
  return { status: "ok", baseline };
}

/** Share of the window from the oldest point to its end, over the window length. */
function coverage(inside: readonly WindowPoint[], t: number, window: SameDayWindow): number {
  const end = Math.min(t + window.to, t);
  const oldest = Math.min(...inside.map((p) => p.t));
  return (end - oldest) / (end - (t + window.from));
}

function sum(xs: readonly number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}
