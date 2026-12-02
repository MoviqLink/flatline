import type { ReactElement } from "react";
import type { WitnessSeries } from "@flatline/catalog-types";
import { RAW_SERIES_NOT_STORED } from "../copy/copy.js";
import type { FigureProps } from "../figure/Figure.js";
import { formatValue } from "../figure/format.js";
import { ChartFrame, PLOT, SummaryList } from "./ChartFrame.js";
import { makeTimeScale, makeValueScale, type OnsetMark } from "./scale.js";
import { summarise } from "./summary.js";
import { TraceLine } from "./TraceLine.js";

export interface WitnessChartProps {
  readonly series: WitnessSeries;
  readonly bins: readonly number[];
  readonly currentBin: number;
  readonly onset: OnsetMark | null;
  readonly mode: FigureProps["mode"];
}

/**
 * One Family. `series.points` is drawn from one Series whose source, retrieval time and
 * certainty are stated once for the whole Series; each summary value renders through Figure with
 * those. `rawPoints` is a second dashed line, or one line of text with the credit and a link.
 * Nothing is fetched.
 */
export function WitnessChart(props: WitnessChartProps): ReactElement {
  const { series } = props;
  const scale = makeTimeScale(props.bins, PLOT.left, PLOT.right);
  const raw = series.rawPoints;
  const values = [...series.points, ...(raw ?? [])].flatMap((p) =>
    p.value === null ? [] : [p.value],
  );
  const y = makeValueScale(series.unit, values, PLOT.top, PLOT.bottom);
  const summary = summarise(series.points);
  const label =
    summary.first === null || summary.lowest === null || summary.last === null
      ? `${series.family}: no values`
      : `${series.family}: first ${formatValue(summary.first.value, series.unit)}, lowest ${formatValue(summary.lowest.value, series.unit)}, last ${formatValue(summary.last.value, series.unit)} ${series.unit}`;
  return (
    <section className="witness-chart" data-family={series.family}>
      <h4>{series.family}</h4>
      <ChartFrame scale={scale} currentBin={props.currentBin} onset={props.onset} label={label}>
        {raw !== null && (
          <TraceLine name="raw" points={raw} scale={scale} y={y} stroke="var(--ink-soft)" dashed />
        )}
        <TraceLine name="series" points={series.points} scale={scale} y={y} stroke="var(--light)" />
      </ChartFrame>
      <SummaryList
        summary={summary}
        mode={props.mode}
        figureFor={(v) => ({
          value: v.value,
          unit: series.unit,
          sourceId: series.sourceId,
          observedAt: series.observedAt,
          retrievedAt: series.retrievedAt,
          certainty: series.certainty,
        })}
      />
      {raw === null && (
        <p className="raw-missing" data-chart="raw-missing">
          {RAW_SERIES_NOT_STORED}. {series.creditLine}{" "}
          <a href={series.ownerUrl} rel="noreferrer">
            {series.ownerUrl}
          </a>
        </p>
      )}
      {raw !== null && <p className="credit">{series.creditLine}</p>}
    </section>
  );
}
