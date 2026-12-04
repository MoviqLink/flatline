import type { ReactElement } from "react";
import { useBundle } from "../data/BundleContext.js";
import { localNumber } from "../i18n/translate.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { zoneLabel } from "../time/labels.js";
import { eventAccounts } from "./replay-accounts.js";

export function ReplayBrief(): ReactElement {
  const { bundle } = useBundle();
  const { t, language } = useLanguage();
  const a = eventAccounts[bundle.id];
  const verified = bundle.verifiedAccount;
  const iso = verified.verifiedOnsetUtc ?? verified.assumedOnsetUtc;
  const lang = language === "es" ? 1 : 0;
  const label = t("Event record");
  const format = new Intl.NumberFormat("en", { maximumFractionDigits: 3 });
  const number = (value: number): string =>
    language === "en" ? format.format(value) : localNumber(language, value);
  const figures = [
    { label: "People or customers affected", fact: a?.impact },
    { label: "Generation lost", fact: a?.generationLost },
  ];
  return (
    <section className="replay-card replay-brief" aria-label={label}>
      <header className="replay-card-heading">
        <h2>{label}</h2>
      </header>
      {bundle.kind === "simulation" ? (
        <p>
          {t(
            "The scenario models a cascade through Europe. The device and demand series are generated from the same scenario.",
          )}
        </p>
      ) : (
        <>
          <time className="mono small" dateTime={iso}>
            {iso.slice(0, 10)}
          </time>
          <dl>
            {[
              { label: "Affected area", note: a?.area },
              { label: "Reported cause", note: a?.cause },
            ].flatMap(({ label, note }) =>
              note === undefined ? (
                []
              ) : (
                <div key={label}>
                  <dt>{t(label)}</dt>
                  <dd>{note[0][lang]}</dd>
                </div>
              ),
            )}
            {figures.flatMap(({ label, fact }) =>
              fact === undefined ? (
                []
              ) : (
                <div key={label}>
                  <dt>{t(label)}</dt>
                  <dd>
                    {fact.qualifier !== "reported" && <>{t(fact.qualifier)} </>}
                    {number(fact.value)} {t(fact.unit)}
                  </dd>
                </div>
              ),
            )}
            {a?.restoration?.map((row) => (
              <div key={row.at}>
                <dt>{t("Reported restoration")}</dt>
                <dd>
                  {row.what[lang]} · {zoneLabel(Date.parse(row.at) / 1000, bundle.timeZone)}
                </dd>
              </div>
            ))}
          </dl>
          <div className="replay-satellite">
            <h3>{t("Satellite imagery")}</h3>
            <p>{t("No satellite image has a verified capture time inside this replay.")}</p>
            {bundle.id === "iberia" && (
              <small>
                {t("The archive has daily images. The pass time over Iberia was unavailable.")}
              </small>
            )}
          </div>
        </>
      )}
    </section>
  );
}
