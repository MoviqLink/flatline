/**
 * Piece 7: P(outage) (Requirement 18).
 *
 * A two-state hidden Markov model (normal, outage) run forward over the zone evidence. The
 * likelihood ratio of its two states is exactly `exp(E)`, with no typed emission weight, so the
 * forward step multiplies the predicted odds by `exp(E)` and nothing else.
 *
 * The state is kept as log-odds. The evidence of a drop to a few thousand megawatts can reach 355,
 * where `exp(E)` and the odds overflow a double long before the probability itself matters. The
 * probability is read off the log-odds only at the end and carries no interval.
 *
 * Pure: the two transition probabilities come from the settings.
 */
import type { DetectorSettings } from "../types/settings.js";
import type { BlockId, FamilyId } from "../types/zone.js";
import { blockWeights } from "./block-weights.js";

/** The hidden Markov state: the log-odds of `outage` against `normal` after the latest bin. */
export interface HiddenMarkovState {
  readonly logOdds: number;
}

export type TransitionSettings = Pick<DetectorSettings, "transitionIn" | "transitionOut">;

/** One family of the zone at one bin, as the zone evidence reads it. */
export interface FamilyEvidenceInput {
  readonly family: FamilyId;
  readonly block: BlockId;
  /** Devices expected in this bin; 0 for a level or grid family. */
  readonly devicesExpected: number;
  /** The evidence of this bin alone. Missing (null, undefined, not finite) adds nothing. */
  readonly evidence: number | null | undefined;
}

/** `1 / (1 + exp(-x))` without overflow for either sign of `x`. Exact 0 and 1 at the extremes. */
export function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

/** P(outage) from the state. A point value in [0, 1] (Requirements 18.2, 18.6). */
export function pOutage(state: HiddenMarkovState): number {
  return sigmoid(state.logOdds);
}

/**
 * The resting state: the stationary distribution of the transition matrix,
 * `pIn / (pIn + pOut)`, which is `72 / 105,264` for the initial settings (Requirement 18.10).
 */
export function restingState(settings: TransitionSettings): HiddenMarkovState {
  return { logOdds: Math.log(settings.transitionIn) - Math.log(settings.transitionOut) };
}

/**
 * The prediction step: the log-odds after one bin of transitions, before the evidence.
 *
 * `p' = p (1 - pOut) + (1 - p) pIn` and `1 - p' = p pOut + (1 - p) (1 - pIn)`, with `p` and
 * `1 - p` both read from the log-odds so that neither loses its small side.
 */
export function predictLogOdds(logOdds: number, settings: TransitionSettings): number {
  const { transitionIn: pIn, transitionOut: pOut } = settings;
  const p = sigmoid(logOdds);
  const q = sigmoid(-logOdds);
  return Math.log(p * (1 - pOut) + q * pIn) - Math.log(p * pOut + q * (1 - pIn));
}

/**
 * One forward step. The predicted odds are multiplied by `exp(E)`, which in log-odds is a sum.
 * Missing evidence adds nothing.
 */
export function forwardStep(
  state: HiddenMarkovState,
  evidence: number | null | undefined,
  settings: TransitionSettings,
): HiddenMarkovState {
  const e = evidence !== null && evidence !== undefined && Number.isFinite(evidence) ? evidence : 0;
  return { logOdds: predictLogOdds(state.logOdds, settings) + e };
}

/**
 * The zone evidence of one bin: the evidence of the bin alone (not a CUSUM), as a weighted mean
 * inside each block with the weights of `blockWeights` (shared with piece 6), added over blocks.
 * The result does not depend on the order of the families.
 */
export function zoneEvidence(families: readonly FamilyEvidenceInput[]): number {
  const byBlock = new Map<BlockId, FamilyEvidenceInput[]>();
  for (const f of families) {
    const members = byBlock.get(f.block);
    if (members === undefined) byBlock.set(f.block, [f]);
    else members.push(f);
  }
  let total = 0;
  for (const members of byBlock.values()) {
    const weights = blockWeights(members.map((m) => m.devicesExpected));
    members.forEach((m, i) => {
      const e = m.evidence;
      if (e !== null && e !== undefined && Number.isFinite(e)) total += (weights[i] ?? 0) * e;
    });
  }
  return total;
}
