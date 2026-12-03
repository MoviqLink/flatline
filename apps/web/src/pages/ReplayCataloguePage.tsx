import { useState, type ReactElement } from "react";
import type { CatalogEntry } from "@flatline/catalog-types";
import { CATALOGUE_UNAVAILABLE, NO_REPLAY_BUILT, SIMULATION_LABEL } from "../copy/copy.js";
import { onsetText } from "../catalogue/CatalogueRow.js";
import { useCatalog } from "../data/CatalogContext.js";
import { useScoreboard } from "../data/ScoreboardContext.js";
import { Link } from "../router/Router.js";
import { Bar } from "../ui/Bar.js";
import { Notice, Skeleton } from "../ui/Notice.js";
import { PageHead } from "../ui/PageHead.js";
import { ShowAll } from "../ui/ShowAll.js";
import { formatPercent } from "../ui/format.js";
import {
  FILTERS,
  eventSummaries,
  matchesFilter,
  type EventSummary,
  type HistoryFilter,
} from "./history/levels.js";

function EventCard(props: {
  readonly entry: CatalogEntry;
  readonly summary: EventSummary | undefined;
}): ReactElement {
  const { entry, summary } = props;
  const sim = entry.kind === "simulation";
  return (
    <Link
      href={`/history/${encodeURIComponent(entry.id)}`}
      className="card event-card"
      data-simulation={sim}
    >
      <span className="mono small">{onsetText(entry)}</span>
      <h3>{entry.name}</h3>
      <span className="small">{entry.zones.join(", ")}</span>
      {sim && <span className="chip">{SIMULATION_LABEL}</span>}
      {summary === undefined ? (
        <span className="chip" data-level="no_reading">
          not scored
        </span>
      ) : (
        <>
          <span
            className="chip"
            data-level={summary.level === "none" ? "no_reading" : summary.level}
          >
            {summary.level === "none"
              ? "not detected"
              : summary.level === "watch"
                ? "watch only"
                : "confirmed"}
          </span>
          {summary.peakDarkShare !== null && (
            <span className="zone-share">
              <Bar share={summary.peakDarkShare} label="Peak dark share" />
              <span className="mono small">
                {formatPercent(summary.peakDarkShare)} peak dark share
              </span>
            </span>
          )}
        </>
      )}
      <span className="small">
        Recording reaches {entry.hoursAfterOnset} h after the onset. reference
      </span>
    </Link>
  );
}

export function ReplayCataloguePage(): ReactElement {
  const catalog = useCatalog();
  const board = useScoreboard();
  const [filter, setFilter] = useState<HistoryFilter>("all");
  let body: ReactElement;
  if (catalog.status === "loading") {
    body = <Skeleton rows={4} />;
  } else if (
    catalog.status === "missing" ||
    (catalog.status === "ready" && catalog.value.events.length === 0)
  ) {
    body = <Notice>{NO_REPLAY_BUILT}</Notice>;
  } else if (catalog.status === "ready") {
    const sums = eventSummaries(board.status === "ready" ? board.value : null);
    const shown = catalog.value.events.filter((e) => matchesFilter(filter, e.kind, sums.get(e.id)));
    body = (
      <>
        <div className="button-row" role="group" aria-label="Filter">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className="chip"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <Notice>No event matches this filter.</Notice>
        ) : (
          <ShowAll
            className="card-grid"
            label="Replays"
            items={shown}
            render={(e) => <EventCard entry={e} summary={sums.get(e.id)} />}
          />
        )}
      </>
    );
  } else {
    body = <Notice>{`${CATALOGUE_UNAVAILABLE}: ${catalog.reason}`}</Notice>;
  }
  return (
    <div className="page catalogue-page">
      <PageHead page="history" />
      {body}
    </div>
  );
}
