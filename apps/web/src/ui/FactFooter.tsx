import type { ReactElement } from "react";
import type { Fact } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { originWords } from "../copy/readings.js";
import { utcClock, utcStamp } from "./time.js";

/** Use once under a chart when all figures identified by its label have this provenance. */
export function FactFooter({
  fact,
  label,
}: {
  readonly fact: Fact;
  readonly label?: string;
}): ReactElement {
  const { t } = useLanguage();
  return (
    <p className="fact-footer small">
      {label && <span>{label} · </span>}
      <strong>
        <time dateTime={new Date(Number(fact.observedAt) * 1000).toISOString()}>
          {t("Latest reading: {time}", { time: utcClock(Number(fact.observedAt)) })}
        </time>
      </strong>
      <span>
        {" "}
        · {utcStamp(Number(fact.observedAt)).slice(0, 10)} · {t(originWords(fact.certainty))}
      </span>
    </p>
  );
}
