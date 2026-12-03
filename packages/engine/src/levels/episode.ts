/**
 * The Episode lifecycle (Requirement 36) and the "recovering" label (Requirement 18.11).
 *
 * An Episode is the period during which the engine holds an outage open for a zone. It opens at
 * the first bin where the zone statistic of piece 6 reaches the onset threshold with no Episode
 * open (the level `watch`). It closes in one of two ways that cannot both apply:
 *
 * - it has reached P(outage) >= 1/2 in some bin since it opened, and P(outage) falls below 1/2:
 *   it closes at that bin (criterion 2);
 * - P(outage) has been below 1/2 in every bin since it opened, and the zone statistic has stayed
 *   below the threshold for `episodeQuietBins` consecutive bins: it closes at the last of them
 *   (criterion 7).
 *
 * After a close no Episode opens until the zone statistic has been below the threshold in at
 * least one bin since the close (criterion 4). The bin of the close itself counts: the onset CUSUMs
 * restart there, so its zone statistic is zero, and a new Episode needs new evidence from zero.
 *
 * Pure. One step per bin, a handful of numbers of state. Its opening and closing bins are the ones
 * that the baseline freeze, the memory cut and the attribution start key off (criterion 5).
 */
import type { DetectorSettings } from "../types/settings.js";
import type { Bin } from "../types/witness.js";

/** The Episode record of one zone. A part of the engine state, so plain JSON. */
export interface EpisodeState {
  readonly open: boolean;
  readonly openedAt: Bin | null;
  /** P(outage) >= 1/2 in at least one bin since opening (criterion 2). */
  readonly reachedHalf: boolean;
  /** Peak of the fused dark share since opening, for the recovering label (criterion 3). */
  readonly peakFusedDarkShare: number;
  /** The zone statistic has been below the threshold in a bin since the last close (criterion 4). */
  readonly belowThresholdSinceClose: boolean;
  /** Consecutive bins below the threshold while P(outage) has never reached 1/2 (criterion 7). */
  readonly quietBins: number;
}

/** A zone that has never had an Episode may open one at once. */
export const INITIAL_EPISODE: EpisodeState = {
  open: false,
  openedAt: null,
  reachedHalf: false,
  peakFusedDarkShare: 0,
  belowThresholdSinceClose: true,
  quietBins: 0,
};

export type EpisodeSettings = Pick<DetectorSettings, "onsetThreshold" | "episodeQuietBins">;

/** What one bin tells the lifecycle. */
export interface EpisodeInput {
  readonly bin: Bin;
  /** The zone statistic of piece 6 (sum over blocks of the block statistics). */
  readonly zoneStatistic: number;
  /** P(outage) of this bin, from piece 7. */
  readonly pOutage: number;
  /** The fused dark share of this bin from piece 9, or null when there is none. */
  readonly fusedDarkShare: number | null;
}

export type EpisodeTransition = "opened" | "closed" | "none";

export interface EpisodeStep {
  readonly state: EpisodeState;
  /** What happened at this bin. */
  readonly transition: EpisodeTransition;
  /** True while the Episode is open and the fused dark share is below half of its peak. */
  readonly recovering: boolean;
}

/** A fused dark share below half of the peak since opening. Needs an open Episode with a peak. */
export function isRecovering(state: EpisodeState, fusedDarkShare: number | null): boolean {
  if (!state.open || fusedDarkShare === null) return false;
  return state.peakFusedDarkShare > 0 && fusedDarkShare < state.peakFusedDarkShare / 2;
}

/** The record after an Episode has closed. */
function closed(): EpisodeState {
  return {
    open: false,
    openedAt: null,
    reachedHalf: false,
    peakFusedDarkShare: 0,
    belowThresholdSinceClose: true,
    quietBins: 0,
  };
}

/** One bin of the lifecycle. */
export function episodeStep(
  state: EpisodeState,
  input: EpisodeInput,
  settings: EpisodeSettings,
): EpisodeStep {
  const below = input.zoneStatistic < settings.onsetThreshold;
  const fused = input.fusedDarkShare;

  if (!state.open) {
    if (below) {
      const next = state.belowThresholdSinceClose
        ? state
        : { ...state, belowThresholdSinceClose: true };
      return { state: next, transition: "none", recovering: false };
    }
    if (!state.belowThresholdSinceClose) return { state, transition: "none", recovering: false };
    const opened: EpisodeState = {
      open: true,
      openedAt: input.bin,
      reachedHalf: input.pOutage >= 0.5,
      peakFusedDarkShare: fused ?? 0,
      belowThresholdSinceClose: false,
      quietBins: 0,
    };
    return { state: opened, transition: "opened", recovering: false };
  }

  if (input.pOutage >= 0.5) {
    const next: EpisodeState = {
      ...state,
      reachedHalf: true,
      quietBins: 0,
      peakFusedDarkShare: Math.max(state.peakFusedDarkShare, fused ?? 0),
    };
    return { state: next, transition: "none", recovering: isRecovering(next, fused) };
  }
  if (state.reachedHalf) return { state: closed(), transition: "closed", recovering: false };

  const quietBins = below ? state.quietBins + 1 : 0;
  if (quietBins >= settings.episodeQuietBins) {
    return { state: closed(), transition: "closed", recovering: false };
  }
  const next: EpisodeState = {
    ...state,
    quietBins,
    peakFusedDarkShare: Math.max(state.peakFusedDarkShare, fused ?? 0),
  };
  return { state: next, transition: "none", recovering: isRecovering(next, fused) };
}
