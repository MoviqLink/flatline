import type { ReactElement } from "react";
import type { GridZone, StateFile } from "@flatline/catalog-types";
import { useLive } from "../../live/LiveContext.js";
import { Bar } from "../../ui/Bar.js";
import { FactText } from "../../ui/FactText.js";
import { PageHead } from "../../ui/PageHead.js";
import { LiveGate } from "../../ui/LiveState.js";
import { ShowAll } from "../../ui/ShowAll.js";
import { Sparkline } from "../../ui/Sparkline.js";
import { formatPercent } from "../../ui/format.js";
import { utcClock } from "../../ui/time.js";

interface Feed {
  readonly code: string;
  readonly name: string;
  readonly grid: GridZone;
}

/** Zones with an operator feed, the largest shortfall (lowest ratio) first. */
export function feedsOf(state: StateFile): { feeds: Feed[]; without: string[] } {
  const feeds: Feed[] = [];
  const without: string[] = [];
  for (const [code, g] of Object.entries(state.grid)) {
    const name = state.zones[code]?.name ?? code;
    if (g.operatorFeed) feeds.push({ code, name, grid: g });
    else without.push(name);
  }
  feeds.sort(
    (a, b) =>
      (a.grid.ratio?.value ?? Infinity) - (b.grid.ratio?.value ?? Infinity) ||
      a.name.localeCompare(b.name),
  );
  return { feeds, without: without.sort() };
}

export const NO_REFERENCE = "No usual level yet: not enough hours to compare with.";
export const HOW_TO_READ =
  "One card per zone, the largest fall first. The usual level is the middle value of the hours before. The bar is the use now as a share of it.";

function FeedCard(props: { readonly feed: Feed; readonly stale: boolean }): ReactElement {
  const { grid, name } = props.feed;
  const values = grid.series.map((p) => p.value);
  const ratio = grid.ratio?.value ?? null;
  return (
    <article className="card" data-stale={props.stale}>
      <h3>{name}</h3>
      <p>
        <span className="label">Using now</span> <FactText fact={grid.demand} digits={0} />
      </p>
      {grid.reference === null || ratio === null ? (
        <p className="small" data-no-reference>
          {NO_REFERENCE}
        </p>
      ) : (
        <>
          <p>
            <span className="label">Usual level</span> <FactText fact={grid.reference} digits={0} />
          </p>
          <p className="zone-share">
            <Bar share={Math.min(1, ratio)} label="Use now against the usual level" />
            <span className="mono small">{formatPercent(ratio)} of usual</span>
          </p>
        </>
      )}
      <Sparkline
        values={values}
        reference={grid.reference?.value ?? null}
        summary={`Electricity use in ${name} over the last eight hours, with the usual level as a dashed line.`}
      />
      <p className="spark-ends small" aria-hidden="true">
        <span>8 hours ago</span>
        <span>now</span>
      </p>
      <p className="spark-key small" aria-hidden="true">
        <span data-key="use">Use</span>
        <span data-key="usual">Usual level</span>
      </p>
      <p className="small">
        Last figure at {utcClock(Number(grid.demand.observedAt))} · source:{" "}
        {grid.demand.sourceId.join(", ")}
      </p>
    </article>
  );
}

export function GridPage(): ReactElement {
  const { state, view } = useLive();
  const { feeds, without } = state === null ? { feeds: [], without: [] } : feedsOf(state);
  return (
    <div className="page">
      <PageHead page="grid" />
      <LiveGate what="Demand from grid operators will appear here as cards, the largest shortfall first." />
      {state !== null && <p className="small grid-how">{HOW_TO_READ}</p>}
      {state !== null && (
        <>
          <ShowAll
            label="Zones with an operator feed"
            className="card-grid"
            items={feeds}
            render={(f) => <FeedCard feed={f} stale={view.freshness === "stale"} />}
          />
          <details className="fold">
            <summary>Zones whose operator publishes no open figure ({without.length})</summary>
            <p>Here Flatline relies on devices alone.</p>
            <p className="small">{without.join(", ")}</p>
          </details>
        </>
      )}
    </div>
  );
}
