/**
 * A toy zone step for the tests of the late window. It reproduces the hand trace of the design:
 * one device family, three devices per observation, `p0 = 0.1`, a CUSUM of the evidence and a
 * window of the last five shares. It is test support, not engine code.
 */
import { deviceEvidence } from "../evidence/device-evidence.js";
import type { LateObservation, ZoneStep } from "./late-window.js";

export interface ToyState {
  readonly cusum: number;
  readonly shares: readonly number[];
  readonly mean: number;
  readonly evidence: number;
}

export const TOY_P0 = 0.1;
const TOY_N = 3;
const TOY_SHARES = 5;

export const toyStart: ToyState = { cusum: 0, shares: [], mean: 0, evidence: 0 };

/** The value of an observation is the number of silent devices out of three. */
export const toyStep: ZoneStep<ToyState, number> = (
  state,
  observations: readonly LateObservation<number>[],
) => {
  if (observations.length === 0) return { ...state, evidence: 0 };
  const n = TOY_N * observations.length;
  const k = observations.reduce((sum, o) => sum + o.value, 0);
  const evidence = deviceEvidence(n, k, TOY_P0);
  const shares = [...state.shares, k / n].slice(-TOY_SHARES);
  const average = shares.reduce((a, b) => a + b, 0) / shares.length;
  return {
    cusum: Math.max(0, state.cusum + evidence),
    shares,
    mean: (average * TOY_N + 0.5) / (TOY_N + 1),
    evidence,
  };
};
