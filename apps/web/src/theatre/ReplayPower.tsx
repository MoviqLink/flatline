import { useEffect, useState, type ReactElement } from "react";
import { zoneName } from "../copy/zone-name.js";
import { useBundle } from "../data/BundleContext.js";
import type { FetchLike } from "../data/loaders.js";
import { localNumber } from "../i18n/translate.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { utcLabel } from "../time/labels.js";
import {
  loadReplayPower,
  sampleAt,
  type PowerSeries,
  type ReplayPower as PowerData,
} from "./power-data.js";
import { ReplayPlot } from "./ReplayPlot.js";

const labels = {
  demand: "Demand",
  generation: "Reported generation",
};
const metricSource = {
  ree: "Grid operator reading",
  "energy-charts": "Published grid data",
  simulation: "Simulated demand",
};

function PowerRow({ series }: { readonly series: PowerSeries }): ReactElement {
  const { bundle, selectedBin } = useBundle();
  const { language, t } = useLanguage();
  const now = sampleAt(series, selectedBin);
  const value = now?.[1];
  const format = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
  const number = (value: number): string =>
    language === "en" ? format.format(value) : localNumber(language, Number(value.toFixed(1)));
  const title = t(labels[series.metric]);
  return (
    <div className="replay-power-reading" data-metric={series.metric}>
      <div className="replay-power-line">
        <h3>{title}</h3>
        <p>
          {value == null ? (
            t("No sample at this time")
          ) : (
            <>
              <strong>{number(value)}</strong> MW
            </>
          )}
        </p>
      </div>
      <ReplayPlot
        bins={bundle.bins}
        bin={selectedBin}
        points={series.points}
        label={t("{metric} over time in megawatts", { metric: title })}
        unit="MW"
        discrete
      />
      <p className="replay-provenance">
        {series.metric === "generation"
          ? t("Sum of reported generation in this archive")
          : t(metricSource[series.source])}
        {value != null && now !== undefined && <> · {utcLabel(now[0])}</>}
        {series.updatedAt !== undefined && (
          <>
            · {t("Last updated")} {series.updatedAt.slice(0, 10)}
          </>
        )}
      </p>
    </div>
  );
}

export function ReplayPower({ fetchImpl }: { readonly fetchImpl: FetchLike }): ReactElement {
  const { bundle, selectedZone } = useBundle();
  const { language, t } = useLanguage();
  const [reading, setReading] = useState<PowerData | null>(null);
  useEffect(() => {
    let active = true;
    void loadReplayPower(bundle.id, fetchImpl).then((value) => {
      if (active) setReading(value);
    });
    return () => {
      active = false;
    };
  }, [bundle.id, fetchImpl]);
  const zone =
    selectedZone ?? bundle.zones.find((z) => reading?.[z] !== undefined) ?? bundle.zones[0];
  const series = zone === undefined ? [] : (reading?.[zone] ?? []);
  const title = t("Electricity");
  return (
    <section className="replay-card replay-power" aria-label={title}>
      <header className="replay-card-heading">
        <h2>{title}</h2>
        {zone !== undefined && <span>{zoneName(zone, language)}</span>}
      </header>
      {reading === null ? (
        <p>{t("Loading grid readings…")}</p>
      ) : series.length === 0 ? (
        <p>{t("No demand or generation readings for this zone in the replay archive.")}</p>
      ) : (
        <>
          {series
            .filter((s) => s.points.some(([, v]) => v !== null))
            .map((s) => (
              <PowerRow key={s.metric} series={s} />
            ))}
          {series.some((s) => s.metric === "demand" && s.points.some(([, v]) => v !== null)) &&
            !series.some(
              (s) => s.metric === "generation" && s.points.some(([, v]) => v !== null),
            ) && (
              <p className="replay-provenance">
                {t("No generation readings for this zone in the replay archive.")}
              </p>
            )}
        </>
      )}
    </section>
  );
}
