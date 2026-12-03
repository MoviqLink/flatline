import type { ReactElement } from "react";
import { WITNESS_REGISTRY } from "@flatline/adapters";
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
  /** Seconds from the last figure to the reading. */
  readonly age: number;
  /** Past the maximum age of its source: stale, and the engine does not count it. */
  readonly late: boolean;
}

/** How old the last figure was at the reading, and whether its source allows that age. */
export function ageOf(grid: GridZone): { age: number; late: boolean } {
  const age = Number(grid.demand.retrievedAt) - Number(grid.demand.observedAt);
  const limit = WITNESS_REGISTRY.find((e) => e.id === grid.demand.sourceId[0])?.maxAgeSeconds;
  return { age, late: limit !== undefined && age > limit };
}

/** Zones with an operator feed: the figures that count, the lowest ratio first; then the late ones, the newest first. */
export function feedsOf(state: StateFile): { feeds: Feed[]; without: string[] } {
  const feeds: Feed[] = [];
  const without: string[] = [];
  for (const [code, g] of Object.entries(state.grid)) {
    const name = state.zones[code]?.name ?? code;
    if (g.operatorFeed) feeds.push({ code, name, grid: g, ...ageOf(g) });
    else without.push(name);
  }
  const ratio = (f: Feed): number => f.grid.ratio?.value ?? Infinity;
  feeds.sort(
    (a, b) =>
      Number(a.late) - Number(b.late) ||
      (a.late ? a.age - b.age : ratio(a) - ratio(b)) ||
      a.name.localeCompare(b.name),
  );
  return { feeds, without: without.sort() };
}

export const NO_REFERENCE = "No usual level yet: not enough hours to compare with.";
export const HOW_TO_READ =
  "One card per zone, the largest fall first. The usual level is the middle value of the hours before. The bar is the use now as a share of it. Operators publish with a delay: a figure too old to count is marked late and comes last.";
export const LATE = "Late figure";
/** "25 min", "2 h 43 min". */
const span = (seconds: number): string => {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
export const lateNote = (age: number): string =>
  `Published ${span(age)} before this reading: too old to count.`;

function FeedCard(props: { readonly feed: Feed; readonly stale: boolean }): ReactElement {
  const { grid, name, age, late } = props.feed;
  const values = grid.series.map((p) => p.value);
  const ratio = grid.ratio?.value ?? null;
  return (
    <article className="card" data-stale={props.stale || late} data-late={late}>
      <h3>{name}</h3>
      <p>
        <span className="label">{late ? "Last figure" : "Using now"}</span>{" "}
        <FactText fact={grid.demand} digits={0} />
      </p>
      {late ? (
        <p className="small">
          <span className="chip" data-grey="true">
            {LATE}
          </span>{" "}
          {lateNote(age)}
        </p>
      ) : grid.reference === null || ratio === null ? (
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
