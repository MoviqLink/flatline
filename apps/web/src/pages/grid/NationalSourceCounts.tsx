import { useEffect, useId, useState, type ReactElement } from "react";
import { useFetch } from "../../data/FetchContext.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { localNumber } from "../../i18n/translate.js";
import { ArchivedConnectivity } from "./ArchivedConnectivity.js";
import { readNationalMaterial, type NationalMaterial } from "./national-source-data.js";
import "./national-source-counts.css";

const WORDS = {
  en: {
    title: "Archived national counts",
    providers: "National counts by provider",
    date: "Source review",
    sourceTime: "Source timestamp",
    summary:
      "Counts from different networks can overlap. Flatline counts the devices it monitors separately.",
  },
  es: {
    title: "Recuentos nacionales archivados",
    providers: "Recuentos nacionales por fuente",
    date: "Fecha de la revisión de fuentes",
    sourceTime: "Hora de referencia de la fuente",
    summary:
      "Puede haber coincidencias entre redes. Flatline contabiliza aparte los dispositivos que monitoriza.",
  },
} as const;

/** Optional country-level source context supplied by the private loopback preview. */
export function NationalSourceCounts({
  zone,
  providers = false,
}: {
  readonly zone: string;
  readonly providers?: boolean;
}): ReactElement | null {
  const { language } = useLanguage();
  const fetcher = useFetch();
  const [file, setFile] = useState<NationalMaterial | null>(null);
  const caption = useId();
  useEffect(() => {
    if (
      !/^[A-Z]{2}$/.test(zone) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)
    )
      return;
    const request = new AbortController();
    setFile(null);
    void fetcher(`/territory/v1/national/${zone}.json`)
      .then(async (response) => (response.ok ? (response.json() as Promise<unknown>) : null))
      .then((json) => {
        if (!request.signal.aborted) setFile(readNationalMaterial(json, zone));
      })
      .catch(() => undefined);
    return () => request.abort();
  }, [zone, fetcher]);
  if (file === null || file.countryCode !== zone) return null;

  const copy = WORDS[language];
  const sourceReview = file.sourceReview;
  const rows = providers
    ? sourceReview?.rows.map((row) => ({
        key: row.id,
        label: row.name,
        scope: row.scope[language],
        counts: row.counts,
        asOf: row.asOf,
      }))
    : sourceReview?.rows.flatMap((row) =>
        row.counts.map((count) => ({
          key: `${row.id}:${count.metric.en}`,
          label: count.metric[language],
          scope: null,
          counts: [count],
          asOf: row.asOf,
        })),
      );
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const clock = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
  return (
    <>
      {sourceReview && (
        <details className="flow-card national-sources" aria-describedby={caption}>
          <summary>{providers ? copy.providers : copy.title}</summary>
          <p className="small" id={caption}>
            {copy.date} ·{" "}
            <time dateTime={sourceReview.date}>{date.format(new Date(sourceReview.date))}</time>
            <br />
            {copy.summary}
          </p>
          <dl>
            {rows?.map((row) => (
              <div key={row.key}>
                <dt>{row.label}</dt>
                {row.counts.map(({ metric, value }) => (
                  <dd key={metric.en}>
                    <strong>{localNumber(language, value)}</strong>
                    {providers && ` ${metric[language]}`}
                  </dd>
                ))}
                {row.scope !== null && <dd className="small">{row.scope}</dd>}
                {row.asOf && (
                  <dd className="small">
                    {copy.sourceTime} ·{" "}
                    <time dateTime={row.asOf}>{clock.format(new Date(row.asOf))} UTC</time>
                  </dd>
                )}
              </div>
            ))}
          </dl>
        </details>
      )}
      {!providers && file.connectivity.length > 0 && (
        <ArchivedConnectivity rows={file.connectivity} />
      )}
    </>
  );
}
