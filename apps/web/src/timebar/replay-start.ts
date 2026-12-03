// Where a replay opens. Pure. The first bins of a bundle have no baseline yet, so a replay opens
// one hour before the onset, or at the first bin where a witness is used if that is later.
import type { ReplayBundle } from "@flatline/catalog-types";
import { onsetOf } from "../charts/scale.js";

export const WARMING_UP_TEXT = "Warming up: not enough history yet";
const LEAD_SECONDS = 3600;

export interface ReplayStart {
  readonly bin: number;
  /** True when the opening bin is not the one an hour before the onset, or it has no witness used. */
  readonly warmingUp: boolean;
}

const usedIn = (bundle: ReplayBundle, bin: number, zone?: string): boolean =>
  (zone === undefined ? bundle.zones : [zone]).some(
    (z) => (bundle.results[z]?.[String(bin)]?.witnesses.used.length ?? 0) > 0,
  );

export function replayStart(bundle: ReplayBundle): ReplayStart {
  const first = bundle.bins[0] as number;
  const onset = onsetOf(bundle.verifiedAccount);
  if (onset === null) return { bin: first, warmingUp: !usedIn(bundle, first) };
  const wanted = onset.t - LEAD_SECONDS;
  const target = [...bundle.bins].reverse().find((b) => b <= wanted) ?? first;
  if (usedIn(bundle, target)) return { bin: target, warmingUp: false };
  const next = bundle.bins.find((b) => b >= target && usedIn(bundle, b));
  return { bin: next ?? target, warmingUp: true };
}

/** A bin with no witness used, before the first bin of that zone where one is used. */
export function isWarmingUp(bundle: ReplayBundle, zone: string, bin: number): boolean {
  if (usedIn(bundle, bin, zone)) return false;
  return bundle.bins.some((b) => b > bin && usedIn(bundle, b, zone));
}
