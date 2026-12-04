import type { ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { useScoreboard } from "../data/ScoreboardContext.js";
import { NO_SCOREBOARD_BUILT, SCOREBOARD_NOT_BUILT } from "../copy/copy.js";
import { isEventRow } from "../scoreboard/EventRows.js";
import { LOADING_SCOREBOARD } from "../scoreboard/words.js";
import { Notice, Skeleton } from "../ui/Notice.js";
import { PageHead } from "../ui/PageHead.js";
import { AccuracyMethods } from "./accuracy/AccuracyMethods.js";
import { AccuracyProof, AccuracySummary, confirmedEvent } from "./accuracy/AccuracyProof.js";
import "./accuracy/accuracy.css";

/** Accuracy. The showcase and the supporting evidence come from the historical validation. */
export function ScoreboardPage(): ReactElement {
  const { t } = useLanguage();
  const state = useScoreboard();
  const head = <PageHead page="scoreboard" />;

  if (state.status === "loading") {
    return (
      <div className="page">
        {head}
        <p className="small">{t(LOADING_SCOREBOARD)}</p>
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
  const confirmed = file.detection.rows.filter(isEventRow).filter(confirmedEvent);
  return (
    <div className="page scoreboard-page">
      {head}
      <AccuracySummary file={file} visibleEvents={confirmed} />
      <AccuracyProof events={confirmed} />
      <AccuracyMethods />
    </div>
  );
}
