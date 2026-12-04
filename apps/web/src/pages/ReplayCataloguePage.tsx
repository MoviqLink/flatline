import { useRef, type MouseEvent, type ReactElement } from "react";
import type { CatalogEntry } from "@flatline/catalog-types";
import { CATALOGUE_UNAVAILABLE, NO_REPLAY_BUILT } from "../copy/copy.js";
import { Words } from "../copy/word-rule.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { useCatalog } from "../data/CatalogContext.js";
import { useScoreboard } from "../data/ScoreboardContext.js";
import { Link, useRouter } from "../router/Router.js";
import { Notice, Skeleton } from "../ui/Notice.js";
import { PageHead } from "../ui/PageHead.js";
import { EventCard } from "./history/EventCard.js";
import { confirmedEvents } from "./history/levels.js";
import "./history/catalogue.css";

const PAGE_SIZE = 6;
const hrefFor = (page: number): string => (page === 1 ? "/history" : "/history?pagina=" + page);

function ConfirmedCatalogue({
  entries,
  peaks,
}: {
  readonly entries: readonly CatalogEntry[];
  readonly peaks: ReadonlyMap<string, number | null>;
}): ReactElement {
  const { t } = useLanguage();
  const { search } = useRouter();
  const grid = useRef<HTMLUListElement>(null);
  const requested = Number(new URLSearchParams(search).get("pagina"));
  const total = Math.ceil(entries.length / PAGE_SIZE);
  const page = Number.isSafeInteger(requested) ? Math.min(total, Math.max(1, requested)) : 1;
  const shown = entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const scrollToCards = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      grid.current?.scrollIntoView?.({ block: "start" });
      grid.current?.focus({ preventScroll: true });
    }
  };
  if (!total) return <Notice>No confirmed replays are available.</Notice>;

  return (
    <>
      <ul
        className="history-grid"
        aria-label={t("Replays")}
        data-count={shown.length}
        ref={grid}
        tabIndex={-1}
      >
        {shown.map((entry) => (
          <li key={entry.id}>
            <EventCard entry={entry} peak={peaks.get(entry.id) ?? null} />
          </li>
        ))}
      </ul>
      {total > 1 && (
        <nav className="history-pagination" aria-label={t("Replay pages")}>
          {page > 1 ? (
            <Link href={hrefFor(page - 1)} aria-label={t("Previous page")} onClick={scrollToCards}>
              ←
            </Link>
          ) : (
            <button type="button" disabled aria-label={t("Previous page")}>
              ←
            </button>
          )}
          {Array.from({ length: total }, (_, index) => {
            const number = index + 1;
            return (
              <Link
                key={number}
                href={hrefFor(number)}
                aria-current={page === number ? "page" : undefined}
                aria-label={t("Replay page {page}", { page: number })}
                onClick={scrollToCards}
              >
                {number}
              </Link>
            );
          })}
          {page < total ? (
            <Link href={hrefFor(page + 1)} aria-label={t("Next page")} onClick={scrollToCards}>
              →
            </Link>
          ) : (
            <button type="button" disabled aria-label={t("Next page")}>
              →
            </button>
          )}
        </nav>
      )}
    </>
  );
}

export function ReplayCataloguePage(): ReactElement {
  const { t } = useLanguage();
  const catalog = useCatalog();
  const board = useScoreboard();
  let body: ReactElement;
  if (catalog.status === "loading") {
    body = <Skeleton rows={4} />;
  } else if (catalog.status === "missing") {
    body = <Notice>{NO_REPLAY_BUILT}</Notice>;
  } else if (catalog.status !== "ready") {
    body = (
      <Notice>
        {t("{title}: {reason}", { title: t(CATALOGUE_UNAVAILABLE), reason: catalog.reason })}
      </Notice>
    );
  } else if (!catalog.value.events.length) {
    body = <Notice>{NO_REPLAY_BUILT}</Notice>;
  } else if (board.status === "loading") {
    body = <Skeleton rows={4} />;
  } else if (board.status !== "ready") {
    body = (
      <Notice>
        <Words text="Confirmed blackout records are unavailable." />
      </Notice>
    );
  } else {
    const peaks = confirmedEvents(board.value);
    const entries = catalog.value.events.filter(
      ({ kind, id }) => kind === "recorded" && peaks.has(id),
    );
    body = <ConfirmedCatalogue entries={entries} peaks={peaks} />;
  }
  return (
    <div className="page catalogue-page">
      <PageHead page="history" />
      {body}
    </div>
  );
}
