/**
 * Piece 5: late data.
 *
 * One window per Zone. It keeps the observations of the last `L` bins (L is the setting
 * `lateWindowBins`) keyed by (family, bin, signal or device id), and a copy of the whole zone
 * state at the start of the window. A late observation replaces its own entry, then the zone
 * state is rebuilt from the copy by walking every bin of the window in data order through the
 * step function. Nothing is cached outside the state, so the memory cut, the gate and freeze and
 * the attribution are all decided again by the step.
 *
 * The module is generic over the zone state `S` and the observation value `V`. The step is a
 * pure function `(state, observations of one bin, bin) => state`. The window is plain data.
 */
import { BIN_SECONDS } from "../baseline/slot.js";
import type { DetectorSettings } from "../types/settings.js";
import type { Bin } from "../types/witness.js";

/** One stored observation. `id` is the signal or device id inside the family. */
export interface LateObservation<V> {
  readonly family: string;
  readonly bin: Bin;
  readonly id: string;
  readonly value: V;
}

export interface LateWindow<S, V> {
  /** First bin of the window. Bins from here on are provisional. */
  readonly windowStart: Bin;
  /** The next bin to be scored. Bins in `[windowStart, nextBin)` have been scored. */
  readonly nextBin: Bin;
  /** The zone state before `windowStart` was scored. */
  readonly snapshot: S;
  /** Stored observations by key, at most `L` bins of them. */
  readonly observations: Readonly<Record<string, LateObservation<V>>>;
}

export type ZoneStep<S, V> = (state: S, observations: readonly LateObservation<V>[], bin: Bin) => S;

export type RejectionReason = "too_late" | "not_yet_scored";

export interface Rejection {
  readonly reason: RejectionReason;
  /** A stated reason, in words. */
  readonly message: string;
}

export type LateOutcome<S, V> =
  | { readonly accepted: true; readonly window: LateWindow<S, V>; readonly state: S }
  | {
      readonly accepted: false;
      readonly window: LateWindow<S, V>;
      readonly state: S;
      readonly rejection: Rejection;
    };

type WindowSettings = Pick<DetectorSettings, "lateWindowBins">;

/** The key of an observation: family, bin and id. */
export function observationKey(o: Pick<LateObservation<unknown>, "family" | "bin" | "id">): string {
  return JSON.stringify([o.family, o.bin, o.id]);
}

/** An empty window whose snapshot is the zone state before `firstBin`. */
export function createLateWindow<S, V>(snapshot: S, firstBin: Bin): LateWindow<S, V> {
  return { windowStart: firstBin, nextBin: firstBin, snapshot, observations: {} };
}

/** True while the figure of `bin` can still change. */
export function isProvisional<S, V>(window: LateWindow<S, V>, bin: Bin): boolean {
  return bin >= window.windowStart;
}

/** The stored observations of one bin, in key order so the step sees a fixed order. */
function observationsOf<V>(
  store: Readonly<Record<string, LateObservation<V>>>,
  bin: Bin,
): LateObservation<V>[] {
  return Object.keys(store)
    .sort()
    .map((key) => store[key] as LateObservation<V>)
    .filter((o) => o.bin === bin);
}

/** Walks the bins `[from, to)` in data order from `start`. */
function replay<S, V>(
  start: S,
  store: Readonly<Record<string, LateObservation<V>>>,
  from: Bin,
  to: Bin,
  step: ZoneStep<S, V>,
): S {
  let state = start;
  for (let bin = from; bin < to; bin += BIN_SECONDS) {
    state = step(state, observationsOf(store, bin), bin);
  }
  return state;
}

/**
 * Delivers an observation. Inside the window it replaces its own entry and the state is rebuilt
 * from the snapshot. Before the window it is refused and nothing changes. `state` is the current
 * zone state, returned as it is when the observation is refused.
 */
export function recordObservation<S, V>(
  window: LateWindow<S, V>,
  state: S,
  observation: LateObservation<V>,
  step: ZoneStep<S, V>,
): LateOutcome<S, V> {
  if (observation.bin < window.windowStart) {
    return {
      accepted: false,
      window,
      state,
      rejection: {
        reason: "too_late",
        message: `bin ${observation.bin} is before the start of the late window (${window.windowStart})`,
      },
    };
  }
  if (observation.bin >= window.nextBin) {
    return {
      accepted: false,
      window,
      state,
      rejection: {
        reason: "not_yet_scored",
        message: `bin ${observation.bin} has not been scored yet (next bin is ${window.nextBin}); deliver it with advanceWindow`,
      },
    };
  }
  const observations = { ...window.observations, [observationKey(observation)]: observation };
  const next = { ...window, observations };
  return {
    accepted: true,
    window: next,
    state: replay(window.snapshot, observations, window.windowStart, window.nextBin, step),
  };
}

/**
 * Scores bins up to and including `bin` with the given observations (all for `bin`; bins skipped
 * on the way are scored empty). When the window is then longer than `L` bins, the oldest bins
 * are folded into the snapshot and their observations dropped; their figures become final.
 */
export function advanceWindow<S, V>(
  window: LateWindow<S, V>,
  state: S,
  bin: Bin,
  incoming: readonly LateObservation<V>[],
  step: ZoneStep<S, V>,
  settings: WindowSettings,
): LateOutcome<S, V> {
  if (bin < window.nextBin) {
    return {
      accepted: false,
      window,
      state,
      rejection: {
        reason: "too_late",
        message: `bin ${bin} was already scored (next bin is ${window.nextBin}); deliver it with recordObservation`,
      },
    };
  }
  const length = settings.lateWindowBins * BIN_SECONDS;
  let observations = { ...window.observations };
  for (const o of incoming) {
    if (o.bin === bin) observations[observationKey(o)] = o;
  }
  let current = state;
  for (let b = window.nextBin; b <= bin; b += BIN_SECONDS) {
    current = step(current, observationsOf(observations, b), b);
  }
  let { windowStart, snapshot } = window;
  const nextBin = bin + BIN_SECONDS;
  if (nextBin - windowStart > length) {
    const newStart = nextBin - length;
    snapshot = replay(snapshot, observations, windowStart, newStart, step);
    windowStart = newStart;
    observations = Object.fromEntries(
      Object.entries(observations).filter(([, o]) => o.bin >= newStart),
    );
  }
  return {
    accepted: true,
    window: { windowStart, nextBin, snapshot, observations },
    state: current,
  };
}
