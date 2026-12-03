import type { ReactElement } from "react";
import type { ScoreboardFile } from "@flatline/catalog-types";
import { Counter } from "../../ui/Counter.js";
import { headlineNumber } from "./headline.js";

const NOT_RECORDED = "not recorded";
const show = (n: number | null): string => (n === null ? NOT_RECORDED : String(n));
const sub = (a: number | null, b: number | null): number | null =>
  a === null || b === null ? null : a - b;

/** Six counters, all from the headline of the file. A figure the file does not carry says so. */
export function AccuracyCounters(props: { readonly file: ScoreboardFile }): ReactElement {
  const f = props.file;
  const total = headlineNumber(f, "eventsTotal");
  const watch = headlineNumber(f, "eventsDetectedAtWatch");
  const confirmed = headlineNumber(f, "eventsDetectedAtConfirmed");
  const delay = headlineNumber(f, "medianDelaySecondsToConfirmed");
  const mistaken = headlineNumber(f, "falseBlackoutAlarms");
  return (
    <div className="counters">
      <Counter label="Events replayed" value={show(total)} unit="events" certainty="measured" />
      <Counter label="Confirmed" value={show(confirmed)} unit="events" certainty="inferred" />
      <Counter
        label="Watch only"
        value={show(sub(watch, confirmed))}
        unit="events"
        certainty="inferred"
      />
      <Counter
        label="Not detected"
        value={show(sub(total, watch))}
        unit="events"
        certainty="inferred"
      />
      <Counter
        label="Median delay to confirmed"
        value={delay === null ? NOT_RECORDED : String(Math.round(delay))}
        unit={delay === null ? "" : "seconds"}
        certainty="inferred"
      />
      <Counter
        label="Alarms called a blackout by mistake"
        value={show(mistaken)}
        unit="alarms"
        certainty="measured"
      />
    </div>
  );
}
