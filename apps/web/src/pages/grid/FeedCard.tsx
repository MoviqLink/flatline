import type { ReactElement } from "react";
import type { GridZone } from "@flatline/catalog-types";
import { formatCount } from "../../figure/format.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { localNumeral } from "../../i18n/translate.js";
import { useLive } from "../../live/LiveContext.js";
import { Bar } from "../../ui/Bar.js";
import { FactFooter } from "../../ui/FactFooter.js";
import { Sparkline } from "../../ui/Sparkline.js";
import { formatPercent } from "../../ui/format.js";
import { utcClock } from "../../ui/time.js";
import { ElectricityTime } from "./ElectricityTime.js";
import { NO_REFERENCE } from "./feeds.js";
import { GenerationMix } from "./GenerationMix.js";
import { GridDetails } from "./GridDetails.js";
import { type GridEntry, gridDetails, gridGeneration, isOlder } from "./grid-details.js";
import "../../styles/generation.css";

function Comparison({ grid }: { readonly grid: GridZone }): ReactElement {
  const { language, t } = useLanguage();
  if (grid.reference === null || grid.ratio === null)
    return (
      <p className="small" data-no-reference>
        {t(NO_REFERENCE)}
      </p>
    );
  return (
    <>
      <p className="zone-share">
        <Bar share={Math.min(1, grid.ratio.value)} label="Use now against the usual level" />
        <span>
          {t("Demand is at {share} of usual.", { share: formatPercent(grid.ratio.value) })}
        </span>
      </p>
      <p className="small">
        {t("Usual level")} · {localNumeral(language, formatCount(grid.reference.value))} MW
      </p>
      <FactFooter fact={grid.reference} label={t("Usual level")} />
      <FactFooter fact={grid.ratio} label={t("Demand compared with the usual level")} />
    </>
  );
}

export function FeedCard({
  grid,
  name,
  stale,
}: {
  readonly grid: GridEntry | undefined;
  readonly name: string;
  readonly stale: boolean;
}): ReactElement {
  const { language, t } = useLanguage();
  const { now } = useLive();
  const primary = grid?.operatorFeed === true ? grid : null;
  const older =
    grid === undefined || primary !== null
      ? undefined
      : gridDetails(grid).metrics.find((row) => row.key === "demand")?.fact;
  const demand =
    primary?.demand ?? (older === undefined ? null : { ...older, unit: "megawatts" as const });
  const late = demand !== null && (stale || isOlder(demand, now));
  const from = primary?.series[0]?.t;
  const to = primary?.series.at(-1)?.t;
  return (
    <section
      className="country-flow electricity-flow"
      data-block="power"
      data-late={late}
      data-feed={primary === null ? "none" : "demand"}
    >
      <article className="card flow-card">
        <h3>{t("Electricity demand")}</h3>
        {demand === null ? (
          <p>{t("No demand in this check.")}</p>
        ) : (
          <>
            <p className="flow-power-amount mono">
              {localNumeral(language, formatCount(demand.value))} MW
            </p>
            <p className="small flow-power-time" data-power="time">
              <ElectricityTime fact={demand} />
            </p>
          </>
        )}
        {primary !== null && from !== undefined && to !== undefined && (
          <>
            <Sparkline
              unit="MW"
              height={56}
              fromLowest
              values={primary.series.map((p) => p.value)}
              reference={late ? null : (primary.reference?.value ?? null)}
              summary={
                t("Electricity use in {name} over the last eight hours.", { name }) +
                (!late && primary.reference ? t(" Dashed line: usual level.") : "")
              }
            />
            <p className="spark-ends small" aria-hidden="true">
              <time dateTime={new Date(from * 1000).toISOString()}>{utcClock(from)}</time>
              {to !== from && (
                <time dateTime={new Date(to * 1000).toISOString()}>{utcClock(to)}</time>
              )}
            </p>
          </>
        )}
        {demand !== null && (
          <details className="fold flow-detail flow-power-provenance">
            <summary>{t("Source and validity")}</summary>
            <FactFooter fact={demand} />
            {demand.sourceId.includes("elexon") && (
              <p className="small">{t("Grid readings cover Great Britain.")}</p>
            )}
            {primary !== null && !late && <Comparison grid={primary} />}
          </details>
        )}
      </article>
      {grid !== undefined && (
        <>
          <GenerationMix mix={gridGeneration(grid)} />
          <GridDetails grid={grid} hideDemand />
        </>
      )}
    </section>
  );
}
