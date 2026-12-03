import type { ReactElement } from "react";
import { highestLevel, type EventRow } from "./EventRows.js";
import { LEVEL_MISSED, LEVEL_WATCH_ONLY, MISSED_NONE, MISSED_TITLE } from "./words.js";

/** Events that did not reach confirmed, as plain in the page as the ones that did. */
export function MissedEvents(props: { readonly events: readonly EventRow[] }): ReactElement {
  const short = props.events.filter((e) => highestLevel(e) !== "confirmed");
  return (
    <section className="scoreboard-table" aria-label={MISSED_TITLE}>
      <h2>{MISSED_TITLE}</h2>
      {short.length === 0 ? (
        <p>{MISSED_NONE}</p>
      ) : (
        <ul>
          {short.map((e) => (
            <li key={e.event} data-missed={e.event}>
              <strong>{e.event}</strong>:{" "}
              {highestLevel(e) === "watch" ? LEVEL_WATCH_ONLY : LEVEL_MISSED}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
