import type { ReactElement } from "react";
import type { FigureMode } from "../shell/figure-mode.js";
import { Cell } from "./Cell.js";
import { ABSENT, EVENTS_TITLE, SECONDS_UNIT, humanize } from "./words.js";

export interface EventRow {
  readonly event: string;
  readonly zones: readonly Record<string, unknown>[];
  readonly [field: string]: unknown;
}

export const isEventRow = (x: unknown): x is EventRow =>
  typeof x === "object" &&
  x !== null &&
  typeof (x as { event?: unknown }).event === "string" &&
  Array.isArray((x as { zones?: unknown }).zones);

const RANK = ["none", "watch", "confirmed"];

/** The highest level over the zones of an event, as the file writes it. Null when no zone says. */
export function highestLevel(e: EventRow): string | null {
  let best: string | null = null;
  for (const z of e.zones) {
    const level = z["highestLevel"];
    if (typeof level !== "string") continue;
    if (best === null || RANK.indexOf(level) > RANK.indexOf(best)) best = level;
  }
  return best;
}

function Delay(props: { readonly value: unknown }): ReactElement {
  const v = props.value;
  if (typeof v === "number") return <span className="mono">{`${String(v)} ${SECONDS_UNIT}`}</span>;
  if (typeof v === "string") return <span>{v}</span>;
  return <span>{ABSENT}</span>;
}

/** One row per event: zones, highest level, delay to each level, kind. */
export function EventRows(props: {
  readonly events: readonly EventRow[];
  readonly mode: FigureMode;
}): ReactElement {
  const heads = ["event", "zones", "highestLevel", "delayToWatch", "delayToConfirmed", "kind"];
  return (
    <section className="scoreboard-table" aria-label={EVENTS_TITLE}>
      <h2>{EVENTS_TITLE}</h2>
      <table>
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h} scope="col">
                {humanize(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {props.events.map((e) => (
            <tr key={e.event} data-event={e.event}>
              <td>{e.event}</td>
              <td>{e.zones.map((z) => String(z["zone"] ?? ABSENT)).join(", ")}</td>
              <td>
                <Cell value={highestLevel(e)} mode={props.mode} />
              </td>
              <td>
                <Delay value={e["delaySecondsToWatch"]} />
              </td>
              <td>
                <Delay value={e["delaySecondsToConfirmed"]} />
              </td>
              <td>
                <Cell value={e["kind"]} mode={props.mode} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
