// One shared time axis for every chart of the panel.
// Bins are placed by index, evenly along the axis. The validator enforces evenly spaced Bins, so
// this is the same position as placing by time, and it is the same arithmetic as the Time_Bar's
// `binToPosition`: a chart and the scrubber line up at every Bin.
import type { Unit } from "@flatline/catalog-types";
import { toInstant } from "../figure/instant.js";

export interface OnsetMark {
  readonly t: number;
  readonly label: "Verified onset" | "Assumed onset";
}

export interface TimeScale {
  readonly bins: readonly number[];
  /** x of a Bin, or null when the Bin is not in the list. */
  xOf(bin: number): number | null;
  /** x of an instant inside the Bin range (even spacing makes this linear), else null. */
  xOfTime(t: number): number | null;
}

export function makeTimeScale(bins: readonly number[], left: number, right: number): TimeScale {
  const n = bins.length;
  const index = new Map(bins.map((b, i) => [b, i] as const));
  const at = (fractionalIndex: number): number =>
    n <= 1 ? left : left + (fractionalIndex / (n - 1)) * (right - left);
  return {
    bins,
    xOf: (bin) => {
      const i = index.get(bin);
      return i === undefined ? null : at(i);
    },
    xOfTime: (t) => {
      if (n === 0 || t < (bins[0] as number) || t > (bins[n - 1] as number)) return null;
      if (n === 1) return left;
      const step = ((bins[n - 1] as number) - (bins[0] as number)) / (n - 1);
      return at((t - (bins[0] as number)) / step);
    },
  };
}

/** Onset of the event: the verified one when there is one, else the assumed one. */
export function onsetOf(account: {
  readonly verifiedOnsetUtc: string | null;
  readonly assumedOnsetUtc: string;
}): OnsetMark | null {
  const verified = account.verifiedOnsetUtc;
  const raw = verified ?? account.assumedOnsetUtc;
  const ms = toInstant(raw).getTime();
  if (Number.isNaN(ms)) return null;
  return { t: ms / 1000, label: verified === null ? "Assumed onset" : "Verified onset" };
}

/** Value to y. A share or probability uses 0..1; any other unit uses the range of its values. */
export function makeValueScale(
  unit: Unit,
  values: readonly number[],
  top: number,
  bottom: number,
): (value: number) => number {
  let lo = 0;
  let hi = 1;
  if (unit !== "share" && unit !== "probability" && values.length > 0) {
    lo = Math.min(...values);
    hi = Math.max(...values);
    if (hi === lo) {
      lo -= 1;
      hi += 1;
    }
  }
  return (v) => bottom - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (bottom - top);
}
