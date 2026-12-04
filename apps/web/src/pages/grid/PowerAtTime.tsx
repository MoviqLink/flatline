import { useMemo, type ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { utcStamp } from "../../ui/time.js";
import { type GridEntry, gridDetails, gridGeneration } from "./grid-details.js";

/** Only measurements stamped with the selected bin are compared. Missing intervals stay empty. */
export function powerAtTime(grid: GridEntry | undefined, at: number) {
  if (!grid) return { demand: null, generation: null };
  const series = grid.operatorFeed ? grid.series.find((point) => point.t === at)?.value : null;
  const last = grid.operatorFeed
    ? grid.demand
    : gridDetails(grid).metrics.find((row) => row.key === "demand")?.fact;
  const mix = gridGeneration(grid);
  return {
    demand:
      series ??
      (last?.observedAt === at ? last.value : null) ??
      (mix?.load?.observedAt === at ? mix.load.value : null),
    generation: mix?.total.observedAt === at ? mix.total.value : null,
  };
}

export function PowerAtTime({
  grid,
  time,
}: {
  readonly grid?: GridEntry | undefined;
  readonly time: number;
}): ReactElement {
  const { t, language } = useLanguage();
  const values = useMemo(() => powerAtTime(grid, time), [grid, time]);
  const format = new Intl.NumberFormat(language === "es" ? "es-ES" : "en", {
    maximumFractionDigits: 0,
  });
  return (
    <section
      className="power-at-time"
      aria-label={t("Power at the selected time")}
      data-map-time={time}
    >
      <div>
        <h4>{t("Power at the selected time")}</h4>
        <time dateTime={new Date(time * 1000).toISOString()}>{utcStamp(time)}</time>
      </div>
      {values.demand === null && values.generation === null ? (
        <p>{t("No grid reading at this time.")}</p>
      ) : (
        <div>
          {values.demand !== null && (
            <p>
              {t("Grid demand")} · <strong>{format.format(values.demand)} MW</strong>
            </p>
          )}
          {values.generation !== null && (
            <p>
              {t("Generation")} · <strong>{format.format(values.generation)} MW</strong>
            </p>
          )}
          <small>{t("National figures cannot establish supply at a particular node.")}</small>
        </div>
      )}
    </section>
  );
}
