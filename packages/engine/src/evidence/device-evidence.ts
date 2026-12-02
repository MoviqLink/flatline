/**
 * Piece 3a: evidence from device Witnesses (Requirement 13). Pure.
 *
 * `n` devices are silent with probability `p0` when normal. In an outage a dark share
 * `d ~ U[0, 1]` comes on top, so a device is silent with `p0 + d (1 - p0)`. Integrating over `d`:
 *
 *   P(k | outage) = (1 - I(p0; k + 1, n - k + 1)) / ((n + 1)(1 - p0))
 *   E = ln P(k | outage) - ln Binomial(k; n, p0)
 *
 * `ln(1 - I)` comes from `lnIncompleteBeta(...).lnOneMinusI`, never as a subtraction from 1.
 * `p0` has no clamp and no epsilon; the Jeffreys 0.5 terms keep it inside (0, 1). `n` has no cap.
 */
import { pooledSilenceRate } from "../baseline/baseline.js";
import { lgamma } from "../stats/gamma.js";
import { lnIncompleteBeta } from "../stats/incomplete-beta.js";

/** `ln Binomial(k; n, p)` for integers `0 <= k <= n` and `0 < p < 1`. */
export function lnBinomialPmf(k: number, n: number, p: number): number {
  const lnChoose = lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);
  return lnChoose + k * Math.log(p) + (n - k) * Math.log1p(-p);
}

/**
 * The evidence of `k` silent of `n` devices against a normal silence rate `p0`, in nats.
 * Zero when `n` is zero (Requirement 13.10). NaN for input outside the domain: a non-integer or
 * negative count, `k > n`, or `p0` outside the open interval (0, 1).
 */
export function deviceEvidence(n: number, k: number, p0: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 || k > n) return Number.NaN;
  if (!(p0 > 0 && p0 < 1)) return Number.NaN;
  if (n === 0) return 0;
  const { lnOneMinusI } = lnIncompleteBeta(p0, k + 1, n - k + 1);
  const lnOutage = lnOneMinusI - Math.log(n + 1) - Math.log1p(-p0);
  return lnOutage - lnBinomialPmf(k, n, p0);
}

/** One baseline Bin of a device Family: `n` devices expected, `k` silent. */
export interface BaselineBin {
  readonly n: number;
  readonly k: number;
}

/** `p0 = (Σ silent + 0.5) / (Σ devices + 1)`, pooled over the baseline Bins (Requirement 13.15). */
export function baselineSilenceRate(bins: readonly BaselineBin[]): number {
  let silent = 0;
  let devices = 0;
  for (const b of bins) {
    silent += b.k;
    devices += b.n;
  }
  return pooledSilenceRate(silent, devices);
}

/** `k` for a device Witness that gives down events: distinct ids, so a repeat counts once. */
export function countSilentDevices(downEventDeviceIds: Iterable<string>): number {
  return new Set(downEventDeviceIds).size;
}

/** What the Engine knows about a source at the Bin being scored (Requirement 12.2, 12.3). */
export type SourceStatus = "fresh" | "stale" | "unreachable";

export interface SourceState {
  /** Time of the newest Observation of the source, UTC epoch seconds; null when there is none. */
  readonly newestObservationAt: number | null;
  /** End of the Bin being scored, UTC epoch seconds. */
  readonly evaluatedAt: number;
  readonly maxAgeSeconds: number;
  /** The caller says the source could not be reached. Reported apart from "silent". */
  readonly unreachable: boolean;
}

/** Unreachable first (the caller said so), then stale (no Observation within the maximum age). */
export function sourceStatus(state: SourceState): SourceStatus {
  if (state.unreachable) return "unreachable";
  const newest = state.newestObservationAt;
  if (newest === null || state.evaluatedAt - newest > state.maxAgeSeconds) return "stale";
  return "fresh";
}

export interface DeviceEvidenceResult {
  readonly status: SourceStatus;
  /** Zero unless the source is fresh. */
  readonly evidence: number;
  /** Devices counted; 0 unless the source is fresh, so silence of a dead feed is never `k`. */
  readonly n: number;
  readonly k: number;
}

/** The evidence of a Family after the staleness gate: a stale or unreachable source adds zero. */
export function gatedDeviceEvidence(
  state: SourceState,
  n: number,
  k: number,
  p0: number,
): DeviceEvidenceResult {
  const status = sourceStatus(state);
  if (status !== "fresh") return { status, evidence: 0, n: 0, k: 0 };
  return { status, evidence: deviceEvidence(n, k, p0), n, k };
}

/** A browser battery report. `readable` is false when the browser cannot read its battery. */
export interface BatteryReport {
  readonly deviceId: string;
  readonly readable: boolean;
  readonly wasCharging: boolean;
  readonly charging: boolean;
}

/**
 * `n` and `k` of sentinel reports. An unreadable report is neither (a browser that cannot read
 * its battery says "charging"). Only a change from charging to battery counts as silent.
 */
export function batteryCounts(reports: readonly BatteryReport[]): BaselineBin {
  const seen = new Map<string, BatteryReport>();
  for (const r of reports) if (r.readable && r.wasCharging) seen.set(r.deviceId, r);
  let k = 0;
  for (const r of seen.values()) if (!r.charging) k += 1;
  return { n: seen.size, k };
}
