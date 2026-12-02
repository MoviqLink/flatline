import type { ReactElement } from "react";

export interface MiniTracePoint {
  readonly t: number;
  /** null is a gap in the line, never the lowest value. */
  readonly value: number | null;
}

export interface MiniTraceProps {
  readonly points: readonly MiniTracePoint[];
  /** Left and right edge of the time axis, epoch seconds. */
  readonly from: number;
  readonly to: number;
  /** Not used by the drawing. The caller shows the summary as visible text, so the drawing is hidden from screen readers and the summary is announced once. */
  readonly summary?: string;
}

const W = 96;
const H = 24;
const PAD = 2;

/** Runs of consecutive numeric points. A null value or a missing bin ends a run. */
export function segments(points: readonly MiniTracePoint[]): MiniTracePoint[][] {
  const steps: number[] = [];
  for (let i = 1; i < points.length; i++) {
    steps.push((points[i] as MiniTracePoint).t - (points[i - 1] as MiniTracePoint).t);
  }
  const step = steps.length === 0 ? Infinity : Math.min(...steps);
  const out: MiniTracePoint[][] = [];
  let run: MiniTracePoint[] = [];
  let previous: MiniTracePoint | null = null;
  for (const p of points) {
    const broken = p.value === null || (previous !== null && p.t - previous.t > step * 1.5);
    if (broken && run.length > 0) {
      out.push(run);
      run = [];
    }
    if (p.value !== null) run.push(p);
    previous = p;
  }
  if (run.length > 0) out.push(run);
  return out;
}

/** Hand-written SVG. The value axis is fixed to 0..1 because a probability never leaves it. */
export function MiniTrace(props: MiniTraceProps): ReactElement {
  const span = Math.max(1, props.to - props.from);
  const x = (t: number): number => PAD + ((t - props.from) / span) * (W - 2 * PAD);
  const y = (v: number): number => PAD + (1 - Math.min(1, Math.max(0, v))) * (H - 2 * PAD);
  const runs = segments(props.points);
  return (
    <svg
      className="mini-trace"
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true"
      focusable="false"
      data-trace-runs={runs.length}
    >
      <line
        x1={PAD}
        x2={W - PAD}
        y1={H - PAD}
        y2={H - PAD}
        stroke="var(--hairline)"
        strokeWidth={1}
      />
      {runs.map((run, i) =>
        run.length === 1 ? (
          <circle
            key={i}
            cx={x((run[0] as MiniTracePoint).t)}
            cy={y((run[0] as MiniTracePoint).value as number)}
            r={1.5}
            fill="var(--light)"
          />
        ) : (
          <polyline
            key={i}
            fill="none"
            stroke="var(--light)"
            strokeWidth={1.5}
            points={run
              .map((p) => `${x(p.t).toFixed(1)},${y(p.value as number).toFixed(1)}`)
              .join(" ")}
          />
        ),
      )}
    </svg>
  );
}
