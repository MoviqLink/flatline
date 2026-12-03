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

function FeedCard(props: { readonly feed: Feed; readonly stale: boolean }): ReactElement {
  const { grid, name } = props.feed;
  const values = grid.series.map((p) => p.value);
  const ratio = grid.ratio?.value ?? null;
  return (
    <article className="card" data-stale={props.stale}>
      <h3>{name}</h3>
      <p>
        <span className="label">Demand now</span> <FactText fact={grid.demand} />
      </p>
      <p>
        <span className="label">Reference</span>{" "}
        {grid.reference === null ? "none yet" : <FactText fact={grid.reference} />}
      </p>
      <p className="zone-share">
        <Bar
          share={Math.min(1, ratio ?? 0)}
          label="Demand against reference"
          alert={ratio !== null && ratio < 0.9 && !props.stale}
        />
        <span className="mono">{ratio === null ? "no ratio" : formatPercent(ratio)}</span>
      </p>
      <Sparkline
        values={values}
        reference={grid.reference?.value ?? null}
        summary={`Demand in ${name} over the last eight hours, with the reference as a dashed line.`}
      />
      <p className="small">
        {utcClock(Number(grid.demand.observedAt))} · {grid.demand.sourceId.join(", ")}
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
      {state !== null && (
        <>
          <ShowAll
            label="Zones with an operator feed"
            className="card-grid"
            items={feeds}
            render={(f) => <FeedCard feed={f} stale={view.freshness === "stale"} />}
          />
          <details className="fold">
            <summary>Zones with no operator feed ({without.length})</summary>
            <p>Here Flatline relies on devices alone.</p>
            <p className="small">{without.join(", ")}</p>
          </details>
        </>
      )}
    </div>
  );
}
