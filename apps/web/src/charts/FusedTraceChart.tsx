import type { ReactElement } from "react";
import type { ReplayBundle, ZoneResult } from "@flatline/catalog-types";
import { NO_HINDSIGHT_FOR_BIN } from "../copy/copy.js";
import { DARK_SHARE_WHAT, LATER_LINE, REAL_TIME_LINE } from "../copy/glossary-text.js";
import { Figure, type FigureProps } from "../figure/Figure.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { localNumeral } from "../i18n/translate.js";
import { zoneName } from "../copy/zone-name.js";
import { formatValue } from "../figure/format.js";
import { ChartFrame, PLOT, SummaryList } from "./ChartFrame.js";
import { buildSegments, runToPoints, type LinePoint } from "./line-path.js";
import { makeTimeScale, makeValueScale, onsetOf } from "./scale.js";
import { summarise } from "./summary.js";
import { TraceLine } from "./TraceLine.js";

export interface FusedTraceChartProps {
  readonly bundle: ReplayBundle;
  readonly zone: string;
  readonly currentBin: number;
  readonly hindsightOn: boolean;
  readonly mode: FigureProps["mode"];
}

type ResultMap = Readonly<Record<string, ZoneResult>> | undefined;

/** A Bin with no ZoneResult, or with no used witness, is a null point: a gap, never a zero. */
function pointsOf(bins: readonly number[], results: ResultMap): LinePoint[] {
  return bins.map((t) => {
    const r = results?.[String(t)];
    return {
      t,
      value: r === undefined || r.witnesses.used.length === 0 ? null : r.fusedDarkShare.value,
    };
  });
}

/**
 * The fused dark share of one Zone, with its interval band. The trace is --confirmed while the
 * Level at the current Bin is confirmed and --light otherwise. The hindsight curve is a second,
 * dashed trace labelled "Hindsight"; the real-time trace is always kept.
 */
export function FusedTraceChart(props: FusedTraceChartProps): ReactElement {
  const { language, t } = useLanguage();
  const { bundle, zone, currentBin } = props;
  const real = bundle.results[zone];
  const late = bundle.hindsight[zone];
  const scale = makeTimeScale(bundle.bins, PLOT.left, PLOT.right);
  const y = makeValueScale("share", [], PLOT.top, PLOT.bottom);
  const level = real?.[String(currentBin)]?.level ?? "none";
  const stroke = level === "confirmed" ? "var(--confirmed)" : "var(--light)";
  const realPoints = pointsOf(bundle.bins, real);
  const latePoints = props.hindsightOn ? pointsOf(bundle.bins, late) : [];
  const summary = summarise(realPoints);
  const at = (t: number): ZoneResult | undefined => real?.[String(t)];
  const place = language === "es" ? zoneName(zone, language) : zone;
  const numeral = (value: number): string => localNumeral(language, formatValue(value, "share"));
  const label =
    summary.first === null || summary.lowest === null || summary.last === null
      ? t("Dark share of {zone}: no values", { zone: place })
      : t(
          "Dark share of {zone} (share of witnesses dark): first {first}, lowest {lowest}, last {last} share",
          {
            zone: place,
            first: numeral(summary.first.value),
            lowest: numeral(summary.lowest.value),
            last: numeral(summary.last.value),
          },
        );
  const bands = buildSegments(realPoints).map((run) => {
    const upper = run.map((p) => ({
      t: p.t,
      value: at(p.t)?.fusedDarkShareInterval.upper.value ?? p.value,
    }));
    const lower = run.map((p) => ({
      t: p.t,
      value: at(p.t)?.fusedDarkShareInterval.lower?.value ?? 0,
    }));
    return `${runToPoints(upper, scale.xOf, y)} ${runToPoints([...lower].reverse(), scale.xOf, y)}`;
  });
  const missingHindsight = props.hindsightOn && late?.[String(currentBin)] === undefined;
  const lastLate = [...latePoints].reverse().find((p) => p.value !== null);
  return (
    <section className="fused-trace" data-level={level}>
      <h4>{t("Dark share")}</h4>
      <p className="small">{t(DARK_SHARE_WHAT)}</p>
      <ChartFrame
        scale={scale}
        currentBin={currentBin}
        onset={onsetOf(bundle.verifiedAccount)}
        label={label}
      >
        {bands.map((points, i) => (
          <polygon
            key={i}
            data-chart="band"
            points={points}
            fill={stroke}
            fillOpacity={0.18}
            stroke="none"
          />
        ))}
        <TraceLine name="realtime" points={realPoints} scale={scale} y={y} stroke={stroke} />
        {props.hindsightOn && (
          <TraceLine
            name="hindsight"
            points={latePoints}
            scale={scale}
            y={y}
            stroke="var(--ink-soft)"
            dashed
          />
        )}
      </ChartFrame>
      <p className="chart-legend">
        {t(REAL_TIME_LINE)}
        {props.hindsightOn ? ` ${t(LATER_LINE)}` : ""}
      </p>
      <SummaryList
        summary={summary}
        mode={props.mode}
        figureFor={(v) => {
          const r = at(v.t) as ZoneResult;
          const f = r.fusedDarkShare;
          return { ...f, provisional: r.provisional };
        }}
      />
      {props.hindsightOn && lastLate !== undefined && (
        <p data-chart="hindsight-summary">
          {t("Later estimate, last:")}{" "}
          <Figure
            {...(late?.[String(lastLate.t)] as ZoneResult).fusedDarkShare}
            hindsight
            mode={props.mode}
          />
        </p>
      )}
      {missingHindsight && <p data-chart="hindsight-missing">{t(NO_HINDSIGHT_FOR_BIN)}</p>}
    </section>
  );
}
