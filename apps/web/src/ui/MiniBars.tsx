import type { ReactElement } from "react";

interface Bar {
  readonly value: number;
  readonly label: string;
  readonly detail: string;
}

const W = 490;
const H = 194;
const LEFT = 44;
const RIGHT = W - 8;
const TOP = 16;
const BASE = H - 40;
const PLOT_HEIGHT = BASE - TOP;

/** Labelled occurrences on a count axis with one bar per input interval. */
export function MiniBars({
  bars,
  summary,
  xLabel,
  format,
}: {
  readonly bars: readonly Bar[];
  readonly summary: string;
  readonly xLabel: string;
  readonly format: (value: number) => string;
}): ReactElement {
  const peak = Math.max(1, ...bars.map(({ value }) => value));
  const step = Math.ceil(peak / 4);
  const tickCount = Math.ceil(peak / step);
  const hi = tickCount * step;
  const slot = (RIGHT - LEFT) / Math.max(1, bars.length);
  const barWidth = Math.min(42, slot * 0.62);
  const y = (value: number) => BASE - (value / hi) * PLOT_HEIGHT;
  return (
    <svg
      className="mini-bars"
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="group"
      aria-label={summary}
    >
      {Array.from({ length: tickCount + 1 }, (_, index) => {
        const value = index * step;
        return (
          <g key={value} aria-hidden="true">
            <line x1={LEFT} x2={RIGHT} y1={y(value)} y2={y(value)} />
            <text x={LEFT - 7} y={y(value)} dy="0.35em" textAnchor="end">
              {format(value)}
            </text>
          </g>
        );
      })}
      <line x1={LEFT} x2={LEFT} y1={TOP} y2={BASE} aria-hidden="true" />
      {bars.map(({ value, label, detail }, index) => {
        const x = LEFT + (index + 0.5) * slot;
        const height = BASE - y(value);
        return (
          <g key={index} tabIndex={0} role="img" aria-label={detail}>
            <title>{detail}</title>
            <rect
              className="mini-bar-target"
              x={x - slot / 2 + 1}
              y={TOP - 8}
              width={slot - 2}
              height={PLOT_HEIGHT + 22}
              aria-hidden="true"
            />
            <rect
              className="mini-bar"
              x={x - barWidth / 2}
              y={y(value)}
              width={barWidth}
              height={height}
              aria-hidden="true"
            />
            <text
              className="mini-bar-value"
              x={x}
              y={y(value) - 5}
              textAnchor="middle"
              aria-hidden="true"
            >
              {format(value)}
            </text>
            <text x={x} y={BASE + 17} textAnchor="middle" aria-hidden="true">
              {label}
            </text>
          </g>
        );
      })}
      <text x={(LEFT + RIGHT) / 2} y={H - 4} textAnchor="middle" aria-hidden="true">
        {xLabel}
      </text>
    </svg>
  );
}
