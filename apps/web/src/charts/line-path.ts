// A null is a gap in the line: never zero, never the lowest value, never an interpolation.
import { segments } from "../rail/MiniTrace.js";

export interface LinePoint {
  readonly t: number;
  readonly value: number | null;
}

/** Runs of consecutive numeric points. A null value, or a Bin missing from the list, ends a run. */
export function buildSegments(points: readonly LinePoint[]): LinePoint[][] {
  return segments(points);
}

/** SVG `points` attribute of one run. */
export function runToPoints(
  run: readonly LinePoint[],
  x: (t: number) => number | null,
  y: (v: number) => number,
): string {
  const out: string[] = [];
  for (const p of run) {
    const px = x(p.t);
    if (px !== null && p.value !== null) out.push(`${px.toFixed(1)},${y(p.value).toFixed(1)}`);
  }
  return out.join(" ");
}
