import type { ReactElement } from "react";
import type { StateFile } from "@flatline/catalog-types";
import { formatCount } from "../../figure/format.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { localNumeral } from "../../i18n/translate.js";
import { countryDevices } from "../../live/country-devices.js";
import { ShareRing } from "../../ui/ShareRing.js";
import { utcClock, utcStamp } from "../../ui/time.js";
import { reportingPercent } from "../devices/ZoneBars.js";

export function BriefNetwork({
  state,
  zone,
}: {
  readonly state: StateFile;
  readonly zone: string;
}): ReactElement {
  const { language, t } = useLanguage();
  const format = (n: number) => localNumeral(language, formatCount(n));
  const { local, totals } = countryDevices(state, zone);
  return (
    <article className="flow-card country-device-count">
      <div>
        <h3>{t("Reporting devices")}</h3>
        {totals && (
          <div className="ring-reading" data-network="total">
            {totals.expected > 0 && (
              <ShareRing
                share={totals.reported / totals.expected}
                value={reportingPercent(totals.reported / totals.expected)}
              />
            )}
            <div>
              <p className="flow-power-amount mono">
                {format(totals.reported)} <small>/ {format(totals.expected)}</small>
              </p>
              <p className="small">{t("Reporting / listed")}</p>
            </div>
          </div>
        )}
      </div>
      {totals === null ? (
        <p>{t("No local device count is available.")}</p>
      ) : (
        <>
          <ul className="family-readings">
            {local.map(({ id, label, count }) => (
              <li key={id} data-device-family={id}>
                <div>
                  <strong>{t(label)}</strong>
                  <time dateTime={new Date(count.reported.observedAt * 1000).toISOString()}>
                    {t("Latest reading: {time}", { time: utcClock(count.reported.observedAt) })}
                  </time>
                </div>
                <div className="family-count">
                  <strong>
                    {format(count.reported.value)} / {format(count.expected.value)}
                  </strong>
                  <span>
                    {t("Silent")} · {format(count.expected.value - count.reported.value)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <details className="flow-detail">
            <summary>{t("Observation times")}</summary>
            <ul>
              {local.map(({ id, label, count }) => (
                <li key={id}>
                  {t(label)} · {utcStamp(count.reported.observedAt)}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </article>
  );
}
