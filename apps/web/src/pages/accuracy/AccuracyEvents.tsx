import type { ReactElement } from "react";
import { catalogOrNull, useCatalog } from "../../data/CatalogContext.js";
import { Cell } from "../../scoreboard/Cell.js";
import { highestLevel, type EventRow } from "../../scoreboard/EventRows.js";
import { ABSENT, EVENTS_TITLE, NOT_RECORDED, humanize } from "../../scoreboard/words.js";
import type { FigureMode } from "../../shell/figure-mode.js";
import { NOT_DETECTED, delayWords, eventName } from "./events-words.js";

const HEADS = ["event", "zones", "highestLevel", "delayToWatch", "delayToConfirmed", "kind"];

function Level(props: { readonly level: string | null }): ReactElement {
  if (props.level === null) return <span>{NOT_RECORDED}</span>;
  const { level } = props;
  return (
    <span className="chip" data-level={level === "none" ? "no_reading" : level}>
      {level}
    </span>
  );
}

function Delay(props: { readonly value: unknown }): ReactElement {
  const v = props.value;
  if (typeof v === "number") return <span className="mono">{delayWords(v)}</span>;
  return <span>{NOT_DETECTED}</span>;
}

/** The table of events of the Accuracy page: the name of each event, delays in words. */
export function AccuracyEvents(props: {
  readonly events: readonly EventRow[];
  readonly mode: FigureMode;
}): ReactElement {
  const index = catalogOrNull(useCatalog());
  return (
    <section className="scoreboard-table" aria-label={EVENTS_TITLE}>
      <h2>{EVENTS_TITLE}</h2>
      <table className="table">
        <thead>
          <tr>
            {HEADS.map((h) => (
              <th key={h} scope="col">
                {humanize(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {props.events.map((e) => (
            <tr key={e.event} data-event={e.event}>
              <td data-label="Event">{eventName(index, e.event)}</td>
              <td data-label="Zones">
                {e.zones.map((z) => String(z["zone"] ?? ABSENT)).join(", ")}
              </td>
              <td data-label="Highest level">
                <Level level={highestLevel(e)} />
              </td>
              <td data-label="Delay to watch">
                <Delay value={e["delaySecondsToWatch"]} />
              </td>
              <td data-label="Delay to confirmed">
                <Delay value={e["delaySecondsToConfirmed"]} />
              </td>
              <td data-label="Kind">
                <Cell value={e["kind"]} mode={props.mode} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
