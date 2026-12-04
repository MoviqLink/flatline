import { useEffect, useState, type ReactElement } from "react";
import type { ReplayBundle } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { Words } from "../copy/word-rule.js";
import { useCatalog } from "../data/CatalogContext.js";
import { useFetch } from "../data/FetchContext.js";
import { loadBundle } from "../data/loaders.js";
import { useScoreboard } from "../data/ScoreboardContext.js";
import { CreditLines } from "../panel/CreditLines.js";
import { eventAccounts } from "../theatre/replay-accounts.js";

export function ArchiveCredits(): ReactElement {
  const { t } = useLanguage();
  const catalog = useCatalog();
  const scoreboard = useScoreboard();
  const fetcher = useFetch();
  const [eventId, setEventId] = useState("");
  const [result, setResult] = useState<{ id: string; bundle: ReplayBundle | null } | null>(null);
  const events = catalog.status === "ready" ? catalog.value.events : [];
  const event = events.find(({ id }) => id === eventId);
  useEffect(() => {
    if (event === undefined) return;
    let active = true;
    void loadBundle(event.bundlePath, fetcher).then((response) => {
      if (active) setResult({ id: event.id, bundle: response.ok ? response.value : null });
    });
    return () => {
      active = false;
    };
  }, [event, fetcher]);
  const report = result?.id === eventId ? result : null;
  const bundle = report?.bundle;
  const sourceUrl = bundle?.verifiedAccount.sourceUrl;
  const account = eventAccounts[eventId];
  const unique = new Set(
    [
      ...(bundle?.creditLines ?? []),
      account?.area[1],
      account?.cause?.[1],
      account?.impact?.source,
      account?.generationLost?.source,
      ...(account?.restoration ?? []).map(({ source }) => source),
    ].filter((line): line is string => Boolean(line)),
  );
  if (
    events.length === 0 &&
    (scoreboard.status !== "ready" || scoreboard.value.creditLines.length === 0)
  ) {
    const loading = catalog.status === "loading" || scoreboard.status === "loading";
    return (
      <p role="status">
        {t(loading ? "Loading archive credits…" : "Archive credits unavailable.")}
      </p>
    );
  }
  return (
    <>
      {scoreboard.status === "ready" && scoreboard.value.creditLines.length > 0 && (
        <section>
          <h3>{t("Validation credits")}</h3>
          <CreditLines lines={scoreboard.value.creditLines} />
        </section>
      )}
      {events.length > 0 && (
        <section id="archive-credits">
          <h3>{t("Historical archive credits")}</h3>
          <label>
            {t("Select an event")}{" "}
            <select value={eventId} onChange={(change) => setEventId(change.target.value)}>
              <option value="">{t("Choose an event")}</option>
              {events.map(({ id, name }) => (
                <option value={id} key={id}>
                  <Words text={name} />
                </option>
              ))}
            </select>
          </label>
          {unique.size > 0 && <CreditLines lines={[...unique]} />}
          {sourceUrl && (
            <p>
              <a href={sourceUrl} rel="noreferrer">
                {t("Published account")}
              </a>
            </p>
          )}
          {eventId !== "" && report === null && (
            <p role="status">{t("Loading archive credits…")}</p>
          )}
          {eventId !== "" && report?.bundle === null && (
            <p role="status">{t("Could not load the event credits.")}</p>
          )}
        </section>
      )}
    </>
  );
}
