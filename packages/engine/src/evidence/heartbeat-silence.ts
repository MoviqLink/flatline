/**
 * Piece 3b: silence of heartbeat devices (Requirement 13.4 to 13.8). Pure.
 *
 * A heartbeat device reports while it is alive, so silence is the signal. State per device is
 * `{ last, gaps }`: the time of the last report and a ring of the last `gapRingSize` gaps.
 *
 *   usual  = max(median(gaps), cadenceFloor[source])
 *   known  = |gaps| >= knownRhythmMinGaps
 *   silent = known and (tEval - last) > silenceMargin × usual
 *   n = known devices, k = silent among them; `tEval` is the end of the Bin.
 *
 * A device with fewer gaps than the minimum is in neither `n` nor `k`.
 */
import { BIN_SECONDS } from "../baseline/slot.js";
import { median } from "../stats/median.js";
import type { DetectorSettings } from "../types/settings.js";

export interface DeviceRhythm {
  /** Time of the last report, UTC epoch seconds. */
  readonly last: number;
  /** The last `gapRingSize` gaps in seconds, oldest first. */
  readonly gaps: readonly number[];
}

/** End of the Bin: the time at which reports with `t < tEval` are seen. */
export function evaluationTime(bin: number): number {
  return bin + BIN_SECONDS;
}

/**
 * Take one report into the state of a device. A report at the same second as `last`, or earlier
 * than it (late data is handled elsewhere), adds no gap and leaves the state unchanged.
 */
export function pushReport(
  state: DeviceRhythm | undefined,
  t: number,
  settings: DetectorSettings,
): DeviceRhythm {
  if (state === undefined) return { last: t, gaps: [] };
  if (t <= state.last) return state;
  return { last: t, gaps: [...state.gaps, t - state.last].slice(-settings.gapRingSize) };
}

/** True when the ring holds enough gaps for the rhythm to be trusted (Requirement 13.7). */
export function hasKnownRhythm(state: DeviceRhythm, settings: DetectorSettings): boolean {
  return state.gaps.length >= settings.knownRhythmMinGaps;
}

/** The larger of the median gap and the measured Cadence_Floor of the source (Requirement 13.5). */
export function usualInterval(gaps: readonly number[], floor: number): number {
  return Math.max(median(gaps) ?? 0, floor);
}

/**
 * True when the time since the last report exceeds `silenceMargin × usual`; false when it does
 * not. Null when the device has no known rhythm: it is not counted at all.
 */
export function isSilent(
  state: DeviceRhythm,
  tEval: number,
  floor: number,
  settings: DetectorSettings,
): boolean | null {
  if (!hasKnownRhythm(state, settings)) return null;
  return tEval - state.last > settings.silenceMargin * usualInterval(state.gaps, floor);
}

export interface HeartbeatDevice {
  readonly state: DeviceRhythm;
  /** Key of the Cadence_Floor in the settings. */
  readonly source: string;
}

export interface HeartbeatCount {
  /** Devices with a known rhythm. */
  readonly n: number;
  /** Silent among them. */
  readonly k: number;
  /** Devices left out of `n` and `k` for a rhythm that is not yet known. */
  readonly excluded: number;
  /** Devices left out because their source has no Cadence_Floor; none is ever invented. */
  readonly unknownSource: number;
}

/** `n` and `k` of one Family and Zone at `tEval`. */
export function countHeartbeat(
  devices: Iterable<HeartbeatDevice>,
  tEval: number,
  settings: DetectorSettings,
): HeartbeatCount {
  let n = 0;
  let k = 0;
  let excluded = 0;
  let unknownSource = 0;
  for (const d of devices) {
    const floor = settings.cadenceFloor[d.source];
    if (floor === undefined) {
      unknownSource += 1;
      continue;
    }
    const silent = isSilent(d.state, tEval, floor, settings);
    if (silent === null) {
      excluded += 1;
      continue;
    }
    n += 1;
    if (silent) k += 1;
  }
  return { n, k, excluded, unknownSource };
}
