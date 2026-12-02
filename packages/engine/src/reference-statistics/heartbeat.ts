import { median } from "../stats/median.js";
import { round3 } from "./round.js";

/**
 * Heartbeat statistic of `reference/METHOD.md` ("Heartbeat statistic (Sensor.Community, WSPR)"),
 * Requirement 8. A device reports while it is alive, and silence is the signal: nothing here is a
 * down event. Pure: the onset is an argument. It uses neither the Usual_Interval nor the
 * Silence_Margin of the detector.
 */

export interface HeartbeatReportRow {
  /** The `location` for Sensor.Community, the receiver for WSPR. */
  readonly deviceId: string;
  /** UTC epoch seconds. */
  readonly t: number;
}

export interface HeartbeatStatistic {
  /** Devices of the zone in the archive, as given by the caller. */
  readonly devices: number;
  /** Devices with at least one report in `[onset - 60 min, onset)`. */
  readonly reportingBefore: number;
  /** Of those, devices with at least one report in `[onset + 30 min, onset + 90 min)`. */
  readonly reportingAfter: number;
  /** `1 - reportingAfter / reportingBefore` to three decimals; null when `reportingBefore` is 0. */
  readonly silentShare: number | null;
  /** Median of `lastReport - onset` over the devices that went silent; null when there are none. */
  readonly medianLastReportOffsetSeconds: number | null;
}

const BEFORE_SECONDS = 3600;
const AFTER_START_SECONDS = 1800;
const AFTER_END_SECONDS = 5400;

/**
 * `reports` are the reports of the devices of one zone; `devices` is how many devices the zone
 * has in the archive (a device with no report at all still counts there). Reports of a device
 * that did not report in the hour before the onset are ignored. The result does not depend on
 * the order of `reports`.
 */
export function heartbeatStatistic(
  reports: readonly HeartbeatReportRow[],
  devices: number,
  onset: number,
): HeartbeatStatistic {
  const before = new Set<string>();
  const after = new Set<string>();
  // Latest report of each device strictly before onset + 30 min.
  const lastReport = new Map<string, number>();
  for (const r of reports) {
    if (!Number.isFinite(r.t)) continue;
    if (r.t >= onset - BEFORE_SECONDS && r.t < onset) before.add(r.deviceId);
    if (r.t >= onset + AFTER_START_SECONDS && r.t < onset + AFTER_END_SECONDS) {
      after.add(r.deviceId);
    }
    if (r.t < onset + AFTER_START_SECONDS) {
      const seen = lastReport.get(r.deviceId);
      if (seen === undefined || r.t > seen) lastReport.set(r.deviceId, r.t);
    }
  }
  let reportingAfter = 0;
  const offsets: number[] = [];
  for (const id of before) {
    if (after.has(id)) {
      reportingAfter += 1;
    } else {
      offsets.push((lastReport.get(id) as number) - onset);
    }
  }
  const reportingBefore = before.size;
  return {
    devices,
    reportingBefore,
    reportingAfter,
    silentShare: reportingBefore === 0 ? null : round3(1 - reportingAfter / reportingBefore),
    medianLastReportOffsetSeconds: median(offsets),
  };
}
