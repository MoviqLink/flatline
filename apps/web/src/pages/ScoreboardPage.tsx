import type { ReactElement } from "react";
import { defaultFetch, useLoadOnce } from "../data/CatalogContext.js";
import { useScoreboard } from "../data/ScoreboardContext.js";
import type { FetchLike } from "../data/loaders.js";
import { NO_SCOREBOARD_BUILT, SCOREBOARD_NOT_BUILT } from "../copy/copy.js";
import { HeadlineFigures } from "../scoreboard/HeadlineFigures.js";
import { MethodSection, loadMethod } from "../scoreboard/method.js";
import { ControlAccounting, ScoreboardTable } from "../scoreboard/ScoreboardTable.js";
import { LOADING_SCOREBOARD } from "../scoreboard/words.js";
import { useFigureMode } from "../shell/figure-mode.js";

/** Scoreboard page. Every figure comes from validation/scoreboard.json, with the certainty it carries. */
export function ScoreboardPage(props: { readonly fetchImpl?: FetchLike }): ReactElement {
  const state = useScoreboard();
  const mode = useFigureMode();
  const method = useLoadOnce(loadMethod, props.fetchImpl ?? defaultFetch);
  const methodText = method.status === "ready" ? method.value : null;

  if (state.status === "loading") {
    return (
      <section>
        <h1>Scoreboard</h1>
        <p>{LOADING_SCOREBOARD}</p>
      </section>
    );
  }
  if (state.status === "missing") {
    return (
      <section>
        <h1>Scoreboard</h1>
        <p>{NO_SCOREBOARD_BUILT}</p>
      </section>
    );
  }
  if (state.status !== "ready") {
    return (
      <section>
        <h1>Scoreboard</h1>
        <p role="alert">{SCOREBOARD_NOT_BUILT}</p>
        <p>{state.reason}</p>
      </section>
    );
  }
  const file = state.value;
  return (
    <section className="scoreboard-page">
      <h1>Scoreboard</h1>
      <HeadlineFigures file={file} mode={mode} />
      <ScoreboardTable title="Detection" rows={file.detection.rows} mode={mode} />
      <ScoreboardTable title="Ablation" rows={file.detection.ablation} mode={mode} />
      <ControlAccounting title="Control accounting" controls={file.controls} mode={mode} />
      <MethodSection method={methodText} title="Method" />
      <section className="scoreboard-credits" aria-label="Credits">
        <h2>Credits</h2>
        <ul>
          {file.creditLines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </section>
    </section>
  );
}
