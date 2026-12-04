import { useState, type ReactElement, type ReactNode } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { localNumeral } from "../../i18n/translate.js";
import { SUPPLY_RECORD, availabilityOf } from "../../copy/supply-record.js";
import { useCatalog } from "../../data/CatalogContext.js";
import { formatCount } from "../../figure/format.js";
import { Link } from "../../router/Router.js";

export const HISTORY_TITLE = "Reliability and history";
export const NO_EVENT =
  "None in the catalogue. The catalogue holds the events Flatline was tested against, not every event there has been.";
export const NO_RECORD = "No national supply record is available in Flatline for this country.";

/** "99.989 %": three decimals, because the years of a reliable grid differ only there. */
export const availabilityText = (share: number): string => `${(share * 100).toFixed(3)} %`;

function Official(props: { readonly zone: string }): ReactElement {
  const { t, language } = useLanguage();
  const r = SUPPLY_RECORD[props.zone];
  if (r === undefined) return <dd data-record="none">{t(NO_RECORD)}</dd>;
  return (
    <dd data-record="official">
      <span className="brief-figure">
        {localNumeral(language, availabilityText(availabilityOf(r)).slice(0, -2))} %
      </span>{" "}
      {t("of the year with supply, for the average customer.")}{" "}
      <span className="small">{t("inferred from an official figure")}</span>
      <span className="brief-line">
        {t(
          "{minutes} minutes without supply and {interruptions} interruptions per customer in {year}.",
          {
            minutes: localNumeral(language, formatCount(Math.round(r.minutes))),
            interruptions: r.interruptions,
            year: String(r.year),
          },
        )}{" "}
        <span className="small">{t("official")}</span>
      </span>
      <details className="figure-sources">
        <summary>{t("Reading details")}</summary>
        {t(r.scope)}
      </details>
    </dd>
  );
}

/**
 * What is known about the supply of one zone: what Flatline's probes saw over the window, the
 * official record of its regulator, and the past events of the catalogue that reached it.
 */
export function BriefHistory(props: {
  readonly zone: string;
  readonly deviceHistory?: ReactNode;
}): ReactElement {
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const { t } = useLanguage();
  const catalog = useCatalog();
  const events =
    catalog.status === "ready"
      ? catalog.value.events.filter((e) => e.kind === "recorded" && e.zones.includes(props.zone))
      : [];
  return (
    <details
      className="history-flow country-register"
      data-block="history"
      aria-label={t(props.deviceHistory ? "Country history" : HISTORY_TITLE)}
    >
      <summary>{t(props.deviceHistory ? "History" : "Supply history")}</summary>
      <dl className="country-history-grid">
        <div className="flow-card">
          <dt>{t("Electricity supply record")}</dt>
          <Official zone={props.zone} />
        </div>
        <div className="flow-card">
          <dt>{t("Catalogue events")}</dt>
          <dd>
            {catalog.status === "loading" ? (
              t("Loading the catalogue.")
            ) : catalog.status !== "ready" ? (
              t("The catalogue could not be read.")
            ) : events.length === 0 ? (
              t(NO_EVENT)
            ) : (
              <ul className="rows">
                {events.map((e) => (
                  <li key={e.id}>
                    <Link href={`/history/${encodeURIComponent(e.id)}`}>{t(e.name)}</Link>
                    {t(": replay it minute by minute.")}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>
      {props.deviceHistory && (
        <details onToggle={(event) => setInventoryOpen(event.currentTarget.open)}>
          <summary>{t("Archived device inventory")}</summary>
          {inventoryOpen && props.deviceHistory}
        </details>
      )}
    </details>
  );
}
