import { useId, type ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { localNumber } from "../../i18n/translate.js";
import type { ConnectivityReading } from "./national-source-data.js";

const WORDS = {
  en: {
    title: "Archived internet connectivity",
    summary:
      "Country-level observations from saved incident windows. Each row gives the last observation available in those files.",
  },
  es: {
    title: "Conectividad de internet archivada",
    summary:
      "Observaciones nacionales de episodios históricos. Cada fila lleva la fecha de la última observación disponible en esos archivos.",
  },
} as const;

export function ArchivedConnectivity({
  rows,
}: {
  readonly rows: readonly ConnectivityReading[];
}): ReactElement {
  const { language } = useLanguage();
  const caption = useId();
  const copy = WORDS[language];
  const clock = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
  return (
    <details className="flow-card national-sources" aria-describedby={caption}>
      <summary>{copy.title}</summary>
      <p className="small" id={caption}>
        {copy.summary}
      </p>
      <dl>
        {rows.map((row) => (
          <div key={row.id}>
            <dt>{row.metric[language]}</dt>
            <dd>
              <strong>{localNumber(language, row.value)}</strong>
            </dd>
            <dd className="small">
              <time dateTime={row.observedAt}>{clock.format(new Date(row.observedAt))} UTC</time>
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
