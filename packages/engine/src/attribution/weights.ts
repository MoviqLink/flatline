/**
 * Piece 8, the weights (Requirements 19, 42). Pure. The sequential test of `sprt.ts` adds them up.
 *
 * Only Attribution_Families weigh. A contribution carries its family's `feedsAttribution` flag, so
 * the silence of an Internet_Dependent_Family (flag false) is dropped here and weighs zero.
 *
 * - Grid demand: the Family's own level evidence of piece 3c, the equal-weight mean over the
 *   signals that carry the evidence flag. Added in every Bin (a persistent drop is measured again).
 * - Frequency: the two-sided evidence E₂ of piece 3c, for the Zones that the series serves.
 * - Routes and the browser battery: one yes-or-no observation per Episode. Their weight is a log
 *   ratio of two Jeffreys probabilities from counts passed in as data; a side with no reference
 *   case is one half.
 */
import { batteryCounts, type BatteryReport } from "../evidence/device-evidence.js";
import { familyLevelEvidence, type SignalEvidence } from "../evidence/level-bin.js";
import type { EngineResult } from "../types/errors.js";
import type { AttributionCounts } from "../types/witness.js";
import type { FamilyId, Zone } from "../types/zone.js";

export type RoutesStatus = "intact" | "not_intact" | "no_data";
export type AttributionCalibration = "calibrated" | "uncalibrated";

/** Counts of a yes-or-no observation under each cause. `null` internet counts: no reference case. */
export interface YesNoCounts {
  readonly yesGivenPower: number;
  readonly noGivenPower: number;
  readonly yesGivenInternet: number | null;
  readonly noGivenInternet: number | null;
}

export interface YesNoWeights {
  readonly pYesGivenPower: number;
  readonly pYesGivenInternet: number;
  /** `ln(P(yes | power) / P(yes | internet))`. */
  readonly yes: number;
  /** `ln(P(no | power) / P(no | internet))`. */
  readonly no: number;
}

const HALF = 0.5;

const valid = (x: number | null): boolean => x === null || (Number.isFinite(x) && x >= 0);

/** Jeffreys estimate of the yes rate: `(yes + a) / (yes + no + 2a)`. */
function jeffreys(yes: number, no: number, prior: number): number {
  return (yes + prior) / (yes + no + 2 * prior);
}

/** The routes counts as a yes-or-no count pair, "yes" being "routes intact". */
export function routesYesNo(counts: AttributionCounts): YesNoCounts {
  return {
    yesGivenPower: counts.routesIntactGivenPower,
    noGivenPower: counts.routesNotIntactGivenPower,
    yesGivenInternet: counts.routesIntactGivenInternet,
    noGivenInternet: counts.routesNotIntactGivenInternet,
  };
}

/** The two log ratios of a yes-or-no observation, with the Jeffreys prior `prior` (0.5). */
export function yesNoWeights(counts: YesNoCounts, prior: number): EngineResult<YesNoWeights> {
  const all = [
    counts.yesGivenPower,
    counts.noGivenPower,
    counts.yesGivenInternet,
    counts.noGivenInternet,
  ];
  const bad = all.findIndex((x) => !valid(x));
  if (bad >= 0) return { ok: false, error: { code: "non_finite_input", path: `counts[${bad}]` } };
  const pPower = jeffreys(counts.yesGivenPower, counts.noGivenPower, prior);
  const noInternetCase = counts.yesGivenInternet === null || counts.noGivenInternet === null;
  const pInternet = noInternetCase
    ? HALF
    : jeffreys(counts.yesGivenInternet as number, counts.noGivenInternet as number, prior);
  return {
    ok: true,
    value: {
      pYesGivenPower: pPower,
      pYesGivenInternet: pInternet,
      yes: Math.log(pPower / pInternet),
      no: Math.log((1 - pPower) / (1 - pInternet)),
    },
  };
}

/**
 * `uncalibrated` while the reference counts hold no internet-only Event (Requirement 19.13). It is
 * a field of the output, not a Fact.
 */
export function attributionCalibration(counts: AttributionCounts): AttributionCalibration {
  const intact = counts.routesIntactGivenInternet;
  const notIntact = counts.routesNotIntactGivenInternet;
  return intact !== null && notIntact !== null && intact + notIntact > 0
    ? "calibrated"
    : "uncalibrated";
}

/** "Intact" when the latest ratio is at least the threshold; no ratio is no data. */
export function routesStatus(ratio: number | null, intactThreshold: number): RoutesStatus {
  if (ratio === null || !Number.isFinite(ratio)) return "no_data";
  return ratio >= intactThreshold ? "intact" : "not_intact";
}

/** The weight of the one routes observation of an Episode; no data weighs zero. */
export function routesWeight(status: RoutesStatus, weights: YesNoWeights): number {
  if (status === "intact") return weights.yes;
  if (status === "not_intact") return weights.no;
  return 0;
}

/**
 * The browser battery observation. Only a change from charging to battery counts, and it weighs
 * `yes`; "charging", an unreadable battery and no report weigh zero (Requirement 19.10).
 */
export function batteryChanged(reports: readonly BatteryReport[]): boolean {
  return batteryCounts(reports).k > 0;
}

/** Grid demand: the Family's level evidence; signals without the evidence flag are ignored. */
export function gridDemandWeight(signals: readonly SignalEvidence[]): number {
  return familyLevelEvidence(signals);
}

/**
 * Frequency: the two-sided evidence of the series, only for a Zone that the series serves. A
 * missing value, a Zone the series does not serve and a Zone without a baseline weigh zero.
 */
export function frequencyWeight(
  zone: Zone,
  servedZones: readonly Zone[],
  evidence: number | null,
): number {
  if (evidence === null || !Number.isFinite(evidence)) return 0;
  return servedZones.includes(zone) ? evidence : 0;
}

/** What one family adds to the test in one Bin, before the flag is applied. */
export interface BinContribution {
  readonly family: FamilyId;
  readonly feedsAttribution: boolean;
  readonly weight: number;
}

/** The per-Bin weight: the sum over the families that feed attribution. */
export function binWeight(contributions: readonly BinContribution[]): number {
  let sum = 0;
  for (const c of contributions) {
    if (c.feedsAttribution && Number.isFinite(c.weight)) sum += c.weight;
  }
  return sum;
}
