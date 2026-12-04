import type { ReactElement } from "react";
import type { PowerMeasurement, StateFile } from "@flatline/catalog-types";
import { zoneName } from "../../copy/zone-name.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useLive } from "../../live/LiveContext.js";
import { FeedCard } from "../grid/FeedCard.js";
import { utcStamp } from "../../ui/time.js";

export function BriefPower(props: {
  readonly state: StateFile | null;
  readonly zone: string;
}): ReactElement {
  const { language, t } = useLanguage();
  const { now, view } = useLive();
  const country = props.state?.zones[props.zone];
  const name = zoneName(props.zone, language, country?.name ?? props.zone);
  const check = country?.powerCheck;
  const format = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
  const readings = [check?.demand, check?.generation].filter((m) => m != null);
  const signalName = (m: PowerMeasurement) =>
    t(m.signal === "demand" ? "Grid demand" : "Generation");
  return (
    <>
      <FeedCard
        grid={props.state?.grid[props.zone]}
        name={name}
        stale={view.freshness === "stale"}
      />
      {check && (
        <section className="card flow-card" aria-label={t("Electrical corroboration")}>
          <h3>{t("Electrical corroboration")}</h3>
          {country?.level === "watch" && <p>{t("Possible incident. Cause unconfirmed.")}</p>}
          {check.evidence && (
            <p>
              <strong>{signalName(check.evidence)}</strong>
              {" · "}
              {format.format(check.evidence.megawatts)} MW
              {" / "}
              {format.format(check.evidence.referenceMW ?? 0)} MW
              {" · "}
              {utcStamp(check.evidence.observedAt)}
              {" · "}
              <a href={check.evidence.url}>{check.evidence.label}</a>
            </p>
          )}
          {readings.length ? (
            <dl className="brief-rows">
              {readings.map((m) => (
                <div key={m.signal}>
                  <dt>{signalName(m)}</dt>
                  <dd>
                    <strong>{format.format(m.megawatts)} MW</strong>
                    {" · "}
                    <time dateTime={new Date(m.observedAt * 1000).toISOString()}>
                      {utcStamp(m.observedAt)}
                    </time>
                    {" · "}
                    <a href={m.url}>{m.label}</a>
                    {now - m.observedAt - m.intervalSeconds > 2700 && (
                      <> · {t("Delayed reading")}</>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>{t("No electrical reading available.")}</p>
          )}
        </section>
      )}
    </>
  );
}
