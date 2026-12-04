import type { ReactElement } from "react";
import type { ScoreboardFile } from "@flatline/catalog-types";
import { useLanguage } from "../../i18n/LanguageContext.js";
import type { Translate } from "../../i18n/translate.js";
import type { EventRow } from "../../scoreboard/EventRows.js";
import { duration } from "./accuracy-time.js";
import { headlineNumber } from "./headline.js";
import "./accuracy-summary.css";

function marks(delay: number, t: Translate): string {
  return t(
    delay === 0
      ? "At the reference time"
      : delay < 0
        ? "Before the reference time"
        : "After the reference time",
  );
}

export function AccuracySummary(props: {
  readonly file: ScoreboardFile;
  readonly visibleEvents: readonly EventRow[];
}): ReactElement | null {
  const { t } = useLanguage();
  const total = headlineNumber(props.file, "eventsTotal");
  const count =
    headlineNumber(props.file, "eventsDetectedAtConfirmed") ?? props.visibleEvents.length;
  const median = headlineNumber(props.file, "medianDelaySecondsToConfirmed");
  const hasResult = total !== null && total > 0 && count >= 0 && count <= total;

  if (!hasResult && median === null) return null;
  return (
    <dl className="accuracy-summary">
      {hasResult && (
        <div>
          <dt>{t("Historical detection")}</dt>
          <dd>
            <strong className="accuracy-summary-result">
              {t("{confirmed} of {total} events confirmed", { confirmed: count, total })}
            </strong>
          </dd>
        </div>
      )}
      {median !== null && (
        <div>
          <dt>{t("Median time to confirmation")}</dt>
          <dd>
            <strong>{duration(median, t)}</strong>
            <span>{marks(median, t)}</span>
          </dd>
        </div>
      )}
    </dl>
  );
}
