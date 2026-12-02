/**
 * Magnitude (Requirement 22): `log10(population × fused dark share × duration in hours)`, in
 * log10 person-hours. Never a customer count. The interval is the image of the dark-share
 * interval under the same monotone formula, so its order is kept.
 *
 * Pure. The population is data: the engine holds none.
 */
import type { EngineResult } from "../types/errors.js";

/** An official figure for the zone and episode. It is what makes a magnitude "calibrated". */
export interface OfficialFigure {
  readonly sourceId: string;
}

export interface MagnitudeInput {
  /** People living in the zone; null or undefined when the caller has none (Requirement 22.8). */
  readonly population: number | null | undefined;
  /** The fused dark share, 0..1. */
  readonly share: number;
  /** The dark-share interval, 0..1. */
  readonly interval: { readonly lower: number; readonly upper: number };
  /** The duration of the episode so far, in hours. */
  readonly durationHours: number;
  readonly official?: OfficialFigure | null;
}

export type MagnitudeEstimate =
  | { readonly status: "missing"; readonly reason: "population_missing" | "zero_dark_share" }
  | {
      readonly status: "estimate";
      readonly estimate: number;
      /** null = unbounded: the lower dark-share bound is zero (Requirement 22.3). */
      readonly lower: number | null;
      readonly upper: number;
      readonly calibration: "calibrated" | "uncalibrated";
      /** The official source id carried when calibrated (Requirement 22.6). */
      readonly officialSourceId: string | null;
    };

const UNIT = "log10 person-hours" as const;

function check(path: string, value: number, max: number): EngineResult<never> | null {
  if (!Number.isFinite(value)) return { ok: false, error: { code: "non_finite_input", path } };
  if (value < 0 || value > max) {
    return { ok: false, error: { code: "out_of_range", path, unit: UNIT } };
  }
  return null;
}

/** Magnitude and its interval, or the reason there is none. */
export function magnitude(input: MagnitudeInput): EngineResult<MagnitudeEstimate> {
  const { population, share, interval, durationHours } = input;
  if (population === null || population === undefined) {
    return { ok: true, value: { status: "missing", reason: "population_missing" } };
  }
  const bad =
    check("population", population, Infinity) ??
    check("share", share, 1) ??
    check("interval.lower", interval.lower, 1) ??
    check("interval.upper", interval.upper, 1) ??
    check("durationHours", durationHours, Infinity);
  if (bad !== null) return bad;
  if (population === 0) {
    return { ok: false, error: { code: "out_of_range", path: "population", unit: UNIT } };
  }
  if (durationHours === 0) {
    return { ok: false, error: { code: "out_of_range", path: "durationHours", unit: UNIT } };
  }
  if (share === 0) return { ok: true, value: { status: "missing", reason: "zero_dark_share" } };

  const scale = population * durationHours;
  const official = input.official ?? null;
  // The interval is widened to contain the estimate, as the dark-share interval itself is.
  const lowerShare = Math.min(interval.lower, share);
  return {
    ok: true,
    value: {
      status: "estimate",
      estimate: Math.log10(scale * share),
      lower: lowerShare > 0 ? Math.log10(scale * lowerShare) : null,
      upper: Math.log10(scale * Math.max(interval.upper, share)),
      calibration: official === null ? "uncalibrated" : "calibrated",
      officialSourceId: official === null ? null : official.sourceId,
    },
  };
}
