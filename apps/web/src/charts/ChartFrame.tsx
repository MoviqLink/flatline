import type { ReactElement, ReactNode } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { Figure, type FigureProps } from "../figure/Figure.js";
import { formatUtc, toInstant } from "../figure/instant.js";
import type { OnsetMark, TimeScale } from "./scale.js";
import type { Summary, SummaryValue } from "./summary.js";

export const CHART_W = 360;
export const CHART_H = 104;
export const PLOT = { left: 8, right: 352, top: 8, bottom: 80 } as const;

const hhmm = (t: number): string => toInstant(t).toISOString().slice(11, 16);

export interface ChartFrameProps {
  readonly scale: TimeScale;
  readonly currentBin: number;
  readonly onset: OnsetMark | null;
  readonly label: string;
  readonly children: ReactNode;
}

/** Axis, current-Bin line, onset mark and the time labels shared by every chart. */
export function ChartFrame(props: ChartFrameProps): ReactElement {
  const { t } = useLanguage();
  const { scale, onset } = props;
  const bins = scale.bins;
  const cx = scale.xOf(props.currentBin);
  const ox = onset === null ? null : scale.xOfTime(onset.t);
  return (
    <svg
      className="chart"
      width={CHART_W}
      height={CHART_H}
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      role="img"
      aria-label={props.label}
    >
      <title>{props.label}</title>
      <line
        x1={PLOT.left}
        x2={PLOT.right}
        y1={PLOT.bottom}
        y2={PLOT.bottom}
        stroke="var(--hairline)"
      />
      {ox !== null && onset !== null && (
        <g data-chart="onset" data-onset-label={onset.label}>
          <line
            x1={ox}
            x2={ox}
            y1={PLOT.top}
            y2={PLOT.bottom}
            stroke="var(--ink-soft)"
            strokeDasharray="2 3"
          />
          <text x={ox + 3} y={PLOT.top + 8} fill="var(--ink-soft)" fontSize={13}>
            {t(onset.label)}
          </text>
        </g>
      )}
      {props.children}
      {cx !== null && (
        <line
          data-chart="current-bin"
          x1={cx}
          x2={cx}
          y1={PLOT.top}
          y2={PLOT.bottom}
          stroke="var(--ink)"
          strokeWidth={1}
        />
      )}
      {bins.length > 0 && (
        <g fill="var(--ink-soft)" fontSize={13} fontFamily="var(--font-mono)">
          <text x={PLOT.left} y={CHART_H - 6}>
            {hhmm(bins[0] as number)}
          </text>
          <text x={PLOT.right} y={CHART_H - 6} textAnchor="end">
            {hhmm(bins[bins.length - 1] as number)} UTC
          </text>
        </g>
      )}
    </svg>
  );
}

export interface SummaryListProps {
  readonly summary: Summary;
  readonly figureFor: (v: SummaryValue) => Omit<FigureProps, "mode">;
  readonly mode: FigureProps["mode"];
}

/** The text summary of a chart. Every value renders through Figure. */
export function SummaryList({ summary, figureFor, mode }: SummaryListProps): ReactElement {
  const { t } = useLanguage();
  if (summary.first === null || summary.lowest === null || summary.last === null) {
    return <p className="chart-summary">{t(summary.text)}</p>;
  }
  const rows: [string, SummaryValue][] = [
    ["First", summary.first],
    ["Lowest", summary.lowest],
    ["Last", summary.last],
  ];
  return (
    <ul className="chart-summary">
      {rows.map(([name, v]) => (
        <li key={name}>
          {t(name)}: <Figure {...figureFor(v)} mode={mode} />
          {name === "Lowest" ? t(" at {time}", { time: formatUtc(v.t, t) }) : ""}
        </li>
      ))}
    </ul>
  );
}
