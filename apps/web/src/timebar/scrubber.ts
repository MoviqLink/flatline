// Pure scrubber arithmetic. Bins are placed by index, evenly along the track,
// whatever their spacing in time. Placing by time cannot reach every Bin on a
// whole-pixel track when two Bins are close in time (Requirement 10.6), so the
// time values are not read; `bins` only gives the count.

export type StepKey = "left" | "right" | "home" | "end";

/** Unrounded pixel position of Bin `index`. One Bin or a zero width gives 0. */
export function binToPosition(index: number, bins: readonly number[], trackWidth: number): number {
  const n = bins.length;
  if (n <= 1 || !(trackWidth > 0)) return 0;
  const i = Math.min(Math.max(index, 0), n - 1);
  return (i / (n - 1)) * trackWidth;
}

/** Index of the Bin nearest `position`, clamped to the track. */
export function positionToBin(
  position: number,
  bins: readonly number[],
  trackWidth: number,
): number {
  const n = bins.length;
  if (n <= 1 || !(trackWidth > 0)) return 0;
  const clamped = Math.min(Math.max(position, 0), trackWidth);
  return Math.round((clamped / trackWidth) * (n - 1));
}

/** One Bin left or right, or the first or last Bin, always within range. */
export function stepBin(index: number, binCount: number, key: StepKey): number {
  if (binCount <= 0) return 0;
  const last = binCount - 1;
  const at = Math.min(Math.max(index, 0), last);
  switch (key) {
    case "left":
      return Math.max(at - 1, 0);
    case "right":
      return Math.min(at + 1, last);
    case "home":
      return 0;
    case "end":
      return last;
  }
}
