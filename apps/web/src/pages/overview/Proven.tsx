import type { ReactElement } from "react";
import { Words } from "../../copy/word-rule.js";
import { useScoreboard } from "../../data/ScoreboardContext.js";
import { Link } from "../../router/Router.js";
import { Counter } from "../../ui/Counter.js";
import { Section } from "../../ui/Section.js";
import { headlineNumber } from "../accuracy/headline.js";

/** Three counters from the scoreboard and a link to Accuracy. Absent: one sentence. */
export function Proven(): ReactElement {
  const board = useScoreboard();
  const file = board.status === "ready" ? board.value : null;
  const total = file === null ? null : headlineNumber(file, "eventsTotal");
  const watch = file === null ? null : headlineNumber(file, "eventsDetectedAtWatch");
  const confirmed = file === null ? null : headlineNumber(file, "eventsDetectedAtConfirmed");
  return (
    <Section
      title="Proven on real blackouts"
      level={2}
      lede="Replayed through the same detector, from open archives."
    >
      {total === null || confirmed === null || watch === null ? (
        <p className="notice">
          <Words text="The scoreboard has not been built yet." />
        </p>
      ) : (
        <div className="counters">
          <Counter
            label="Events replayed"
            value={String(total)}
            unit="events"
            certainty="measured"
          />
          <Counter label="Confirmed" value={String(confirmed)} unit="events" certainty="inferred" />
          <Counter
            label="Not detected"
            value={String(total - watch)}
            unit="events"
            certainty="inferred"
          />
        </div>
      )}
      <p>
        <Link href="/scoreboard" className="button">
          <Words text="Accuracy" />
        </Link>
      </p>
    </Section>
  );
}
