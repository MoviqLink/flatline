import type { ReactElement } from "react";
import type { FigureMode } from "../shell/figure-mode.js";
import { Cell } from "./Cell.js";
import { ABSENT, EVENTS_TITLE, NOT_RECORDED, SECONDS_UNIT, humanize } from "./words.js";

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

/** The level as an outlined chip. Missed and watch-only rows weigh the same as confirmed ones. */
function LevelCell(props: { readonly level: string | null }): ReactElement {
  const { level } = props;
  if (level === null) return <span>{NOT_RECORDED}</span>;
  return (
    <span className="chip" data-level={level === "none" ? "no_reading" : level}>
      {level}
    </span>
  );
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
      <table className="table">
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
              <td data-label="Event">{e.event}</td>
              <td data-label="Zones">
                {e.zones.map((z) => String(z["zone"] ?? ABSENT)).join(", ")}
              </td>
              <td data-label="Highest level">
                <LevelCell level={highestLevel(e)} />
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
