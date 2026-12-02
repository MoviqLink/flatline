import { median } from "../stats/median.js";
import { round3, SECONDS_AFTER_ONSET, SECONDS_BEFORE_ONSET, SPLIT_BEFORE_ONSET } from "./round.js";

/**
 * Routing statistic of `reference/METHOD.md` ("Routing statistic (RIPEstat)"), Requirement 6.
 * Pure: the onset is an argument.
 */

export interface RoutingPoint {
  /** UTC epoch seconds (`timeline[0].starttime`). */
  readonly t: number;
  /** `null` is a value the source did not publish. */
  readonly v: number | null;
}

export interface RoutingResult {
  readonly v4Prefixes: number | null;
  readonly originNetworks: number | null;
}

/**
 * `min(post) / median(pre)` to three decimals. Points with a null value or the value -1 (the
 * source's own "no value") are dropped, as the method says. `pre` is `[onset - 5 h, onset - 30 min)`
 * and `post` is `[onset - 30 min, onset + 3 h)`. The result is `null` when either side is empty,
 * and also when the median of `pre` is zero, where the method would divide by zero.
 */
export function routingRatio(points: readonly RoutingPoint[], onset: number): number | null {
  const lo = onset - SECONDS_BEFORE_ONSET;
  const split = onset - SPLIT_BEFORE_ONSET;
  const hi = onset + SECONDS_AFTER_ONSET;
  const pre: number[] = [];
  const post: number[] = [];
  for (const p of points) {
    if (p.v === null || !Number.isFinite(p.v) || p.v === -1) continue;
    if (p.t >= lo && p.t < split) pre.push(p.v);
    else if (p.t >= split && p.t < hi) post.push(p.v);
  }
  if (pre.length === 0 || post.length === 0) return null;
  const m = median(pre) as number;
  if (m === 0) return null;
  return round3(Math.min(...post) / m);
}

/** `v4Prefixes` from `v4_prefixes_ris` and `originNetworks` from `asns_ris`. */
export function routingStatistic(
  v4PrefixesPoints: readonly RoutingPoint[],
  originNetworksPoints: readonly RoutingPoint[],
  onset: number,
): RoutingResult {
  return {
    v4Prefixes: routingRatio(v4PrefixesPoints, onset),
    originNetworks: routingRatio(originNetworksPoints, onset),
  };
}
