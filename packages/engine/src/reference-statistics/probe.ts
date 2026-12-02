import { median } from "../stats/median.js";
import { round3, SECONDS_AFTER_ONSET, SECONDS_BEFORE_ONSET } from "./round.js";

/**
 * Probe statistic of `reference/METHOD.md` ("Probe statistic (RIPE Atlas)"), Requirement 4.
 *
 * Pure: the onset is an argument and nothing is read from a clock or a file. The statistic does
 * not use the Detector_Settings or any of the nine pieces.
 */

/** Length of one window, in seconds (20 minutes). */
export const PROBE_WINDOW_SECONDS = 1200;
/** Step between window starts, in seconds (5 minutes). */
export const PROBE_STEP_SECONDS = 300;

export interface DownEvent {
  readonly deviceId: string;
  /** UTC epoch seconds. */
  readonly t: number;
  /** Operator of the device at the time of the event; `null` when the source gave none. */
  readonly asn: string | null;
}

export interface ProbeWindow {
  /** Window start `s`, UTC epoch seconds. */
  readonly startUtc: number;
  /** Distinct devices with a down event in `[s, s + 1200)`. */
  readonly count: number;
  /** Distinct non-null `asn` values among those events. */
  readonly operators: number;
}

export interface ProbeStatistic {
  readonly peakDisconnected20min: number;
  readonly peakWindowStartUtc: number;
  readonly operatorsInPeak: number;
  /** `count / probesConnected` rounded to three decimals; `null` when `probesConnected` is zero. */
  readonly peakShare: number | null;
  readonly baselineMedian20min: number;
  /** All 93 windows, in time order. */
  readonly windows: readonly ProbeWindow[];
}

/**
 * The windows of the probe statistic for an onset: 93 of them, starting at `onset - 5 h` and
 * advancing by 5 minutes while `s + 1200 <= onset + 3 h`.
 */
export function probeWindowStarts(onset: number): readonly number[] {
  const a = onset - SECONDS_BEFORE_ONSET;
  const b = onset + SECONDS_AFTER_ONSET;
  const starts: number[] = [];
  for (let s = a; s + PROBE_WINDOW_SECONDS <= b; s += PROBE_STEP_SECONDS) starts.push(s);
  return starts;
}

/**
 * Probe statistic for one zone. `downEvents` are the `disconnect` records of probes of the zone
 * (the caller drops connects and probes without a country). A device with several events in one
 * window counts once. The peak is the window with the largest count and, on a tie, the later one.
 * The result does not depend on the order of `downEvents`.
 */
export function probeStatistic(
  downEvents: readonly DownEvent[],
  probesConnected: number,
  onset: number,
): ProbeStatistic {
  const starts = probeWindowStarts(onset);
  const first = starts[0] as number;
  const devices: Set<string>[] = starts.map(() => new Set<string>());
  const operators: Set<string>[] = starts.map(() => new Set<string>());
  for (const e of downEvents) {
    if (!Number.isFinite(e.t)) continue;
    // Window i holds t when first + 300 i <= t < first + 300 i + 1200.
    const hi = Math.floor((e.t - first) / PROBE_STEP_SECONDS);
    const lo = Math.floor((e.t - first - PROBE_WINDOW_SECONDS) / PROBE_STEP_SECONDS) + 1;
    for (let i = Math.max(0, lo); i <= Math.min(starts.length - 1, hi); i++) {
      (devices[i] as Set<string>).add(e.deviceId);
      if (e.asn !== null) (operators[i] as Set<string>).add(e.asn);
    }
  }
  const windows: ProbeWindow[] = starts.map((startUtc, i) => ({
    startUtc,
    count: (devices[i] as Set<string>).size,
    operators: (operators[i] as Set<string>).size,
  }));
  let peak = windows[0] as ProbeWindow;
  for (const w of windows) if (w.count >= peak.count) peak = w;
  // Every fourth window (0, 4, 8, ...) is one of the non-overlapping ones.
  const baseline = median(windows.filter((_, i) => i % 4 === 0).map((w) => w.count)) as number;
  return {
    peakDisconnected20min: peak.count,
    peakWindowStartUtc: peak.startUtc,
    operatorsInPeak: peak.operators,
    peakShare: probesConnected > 0 ? round3(peak.count / probesConnected) : null,
    baselineMedian20min: baseline,
    windows,
  };
}
