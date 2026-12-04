import type { ReactElement } from "react";
import type { Fact } from "@flatline/catalog-types";
import { formatCount } from "../figure/format.js";
import { originWords } from "../copy/readings.js";
import { formatRate } from "./format.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { localNumeral } from "../i18n/translate.js";
import { utcStamp } from "./time.js";

/** The certainty of a fact and, on demand, its observation time: for a figure said in words. */
export function FactOrigin(props: {
  readonly fact: Fact;
  readonly visibleTime?: boolean;
}): ReactElement {
  const { fact } = props;
  const { t } = useLanguage();
  return (
    <span className="fact">
      <span className="small">{t(originWords(fact.certainty))}</span>
      {props.visibleTime && (
        <span className="small brief-line">
          <time dateTime={new Date(Number(fact.observedAt) * 1000).toISOString()}>
            {t("Latest reading: {time}", { time: utcStamp(Number(fact.observedAt)) })}
          </time>
        </span>
      )}
      <details className="figure-sources">
        <summary>{t("Reading details")}</summary>
        {t(fact.certainty)} · {utcStamp(Number(fact.observedAt))}
      </details>
    </span>
  );
}

/** A value in a row of a list: rounded, with its unit and certainty. Its observation time opens on demand. */
export function FactText(props: { readonly fact: Fact; readonly digits?: number }): ReactElement {
  const { fact } = props;
  const { language, t } = useLanguage();
  const text =
    props.digits === undefined
      ? formatRate(fact.value)
      : props.digits === 0
        ? formatCount(fact.value)
        : fact.value.toFixed(props.digits);
  return (
    <span className="fact">
      <span className="mono">{localNumeral(language, text)}</span>{" "}
      <span className="small">
        {t(fact.unit)} · {t(originWords(fact.certainty))}
      </span>
      <details className="figure-sources">
        <summary>{t("Reading details")}</summary>
        {t(fact.certainty)} · {utcStamp(Number(fact.observedAt))}
      </details>
    </span>
  );
}
