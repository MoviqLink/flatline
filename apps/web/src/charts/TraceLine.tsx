import type { ReactElement } from "react";
import { buildSegments, runToPoints, type LinePoint } from "./line-path.js";
import type { TimeScale } from "./scale.js";

export interface TraceLineProps {
  readonly points: readonly LinePoint[];
  readonly scale: TimeScale;
  readonly y: (v: number) => number;
  readonly stroke: string;
  readonly dashed?: boolean;
  /** Value of the data-trace attribute, for tests and styling. */
  readonly name: string;
}

/** One polyline per run. A null point ends a run, so it is a gap. A run of one point is a dot. */
export function TraceLine(props: TraceLineProps): ReactElement {
  const runs = buildSegments(props.points);
  return (
    <g data-trace={props.name} data-trace-runs={runs.length} stroke={props.stroke} fill="none">
      {runs.map((run, i) => {
        const first = run[0] as LinePoint;
        if (run.length === 1) {
          const x = props.scale.xOf(first.t);
          if (x === null) return null;
          return (
            <circle
              key={i}
              cx={x}
              cy={props.y(first.value as number)}
              r={2}
              fill={props.stroke}
              stroke="none"
            />
          );
        }
        return (
          <polyline
            key={i}
            strokeWidth={1.5}
            strokeDasharray={props.dashed === true ? "4 3" : undefined}
            points={runToPoints(run, props.scale.xOf, props.y)}
          />
        );
      })}
    </g>
  );
}
