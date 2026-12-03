import type { ReactElement } from "react";
import { defaultFetch, useLoadOnce } from "../data/CatalogContext.js";
import { useScoreboard } from "../data/ScoreboardContext.js";
import type { FetchLike } from "../data/loaders.js";
import { NO_SCOREBOARD_BUILT, SCOREBOARD_NOT_BUILT } from "../copy/copy.js";
import { Words } from "../copy/word-rule.js";
import { FigureSourcesContext } from "../figure/Figure.js";
import { isEventRow } from "../scoreboard/EventRows.js";
import { flatten } from "../scoreboard/flatten.js";
import { MissedEvents } from "../scoreboard/MissedEvents.js";
import { HeadlineFigures } from "../scoreboard/HeadlineFigures.js";
import { MethodSection, loadMethod } from "../scoreboard/method.js";
import { ControlAccounting, ScoreboardTable } from "../scoreboard/ScoreboardTable.js";
import { LOADING_SCOREBOARD } from "../scoreboard/words.js";
import { useFigureMode } from "../shell/figure-mode.js";
import { Notice, Skeleton } from "../ui/Notice.js";
import { PageHead } from "../ui/PageHead.js";
import { AblationBars } from "./accuracy/AblationBars.js";
import { AccuracyCounters } from "./accuracy/AccuracyCounters.js";
import { AccuracyEvents } from "./accuracy/AccuracyEvents.js";
import { falseAlarmSentence } from "./accuracy/events-words.js";

/** Accuracy. Every figure comes from validation/scoreboard.json, with the certainty it carries. */
export function ScoreboardPage(props: { readonly fetchImpl?: FetchLike }): ReactElement {
  const state = useScoreboard();
  const mode = useFigureMode();
  const method = useLoadOnce(loadMethod, props.fetchImpl ?? defaultFetch);
  const methodText = method.status === "ready" ? method.value : null;
  const head = <PageHead page="scoreboard" />;

  if (state.status === "loading") {
    return (
      <div className="page">
        {head}
        <p className="small">{LOADING_SCOREBOARD}</p>
        <Skeleton rows={4} />
      </div>
    );
  }
  if (state.status === "missing") {
    return (
      <div className="page">
        {head}
        <Notice>{NO_SCOREBOARD_BUILT}</Notice>
      </div>
    );
  }
  if (state.status !== "ready") {
    return (
      <div className="page">
        {head}
        <Notice tone="alert">{SCOREBOARD_NOT_BUILT}</Notice>
        <p>{state.reason}</p>
      </div>
    );
  }
  const file = state.value;
  const events = file.detection.rows.filter(isEventRow);
  const statement = file.verdict?.["statement"];
  const sentence = falseAlarmSentence(file);
  const unmet = file.verdict?.["verdict"] === "does not meet";
  return (
    <FigureSourcesContext.Provider value="on-demand">
      <div className="page scoreboard-page">
        {head}
        <AccuracyCounters file={file} />
        {sentence !== null && (
          <p data-accuracy="false-alarms">
            <Words text={sentence} />
          </p>
        )}
        {typeof statement === "string" && (
          <Notice tone={unmet ? "alert" : undefined}>
            <Words text={statement} />
          </Notice>
        )}
        {events.length > 0 && (
          <>
            <AccuracyEvents events={events} mode={mode} />
            <MissedEvents events={events} />
          </>
        )}
        <details className="fold">
          <summary>How this was computed</summary>
          <p className="small">
            Computed by npm run validate. Settings hash and every figure are in the list below.
          </p>
          <AblationBars rows={file.detection.ablation} />
          <HeadlineFigures file={file} mode={mode} />
          {events.length === 0 && (
            <ScoreboardTable title="Detection" rows={file.detection.rows} mode={mode} />
          )}
          <ScoreboardTable
            title="Ablation"
            rows={file.detection.ablation.map((r) =>
              typeof r === "object" && r !== null ? flatten(r as Record<string, unknown>) : r,
            )}
            mode={mode}
          />
          <ControlAccounting
            title="Control accounting"
            controls={flatten(file.controls)}
            mode={mode}
          />
          <MethodSection method={methodText} title="Method" />
          <section className="scoreboard-credits" aria-label="Credits">
            <h2>Credits</h2>
            <ul>
              {file.creditLines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>
        </details>
      </div>
    </FigureSourcesContext.Provider>
  );
}
