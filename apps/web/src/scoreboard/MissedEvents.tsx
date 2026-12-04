import type { ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { eventName } from "../pages/accuracy/events-words.js";
import { catalogOrNull, useCatalog } from "../data/CatalogContext.js";
import { highestLevel, type EventRow } from "./EventRows.js";
import {
  LEVEL_MISSED,
  LEVEL_WATCH_ONLY,
  MISSED_LEDE,
  MISSED_NONE,
  MISSED_TITLE,
  evidenceWords,
} from "./words.js";

/** Events that did not reach confirmed, as plain in the page as the ones that did, each with what
 * the detector had to go on. */
export function MissedEvents(props: { readonly events: readonly EventRow[] }): ReactElement {
  const { t, language } = useLanguage();
  const index = catalogOrNull(useCatalog());
  const nameOf = (id: string): string => eventName(index, id, language);
  const short = props.events.filter((e) => highestLevel(e) !== "confirmed");
  return (
    <section className="scoreboard-table" aria-label={t(MISSED_TITLE)}>
      <h2>{t(MISSED_TITLE)}</h2>
      {short.length === 0 ? (
        <p>{t(MISSED_NONE)}</p>
      ) : (
        <>
          <p className="small">{t(MISSED_LEDE)}</p>
          <ul>
            {short.map((e) => (
              <li key={e.event} data-missed={e.event}>
                <strong>{nameOf(e.event)}</strong>:{" "}
                {t(highestLevel(e) === "watch" ? LEVEL_WATCH_ONLY : LEVEL_MISSED)}.{" "}
                {evidenceWords(e, language)}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
