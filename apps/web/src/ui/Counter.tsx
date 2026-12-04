import type { ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { localNumeral, type Values } from "../i18n/translate.js";
import { originWords } from "../copy/readings.js";
import { Words } from "../copy/word-rule.js";

/** A counter: label in --signal, figure in --light, unit and certainty small beside it. */
export function Counter(props: {
  readonly label: string;
  readonly value: string;
  readonly unit?: string;
  readonly unitValues?: Values;
  readonly certainty?: string;
  readonly detail?: string;
}): ReactElement {
  const { language, t } = useLanguage();
  return (
    <div className="counter" data-figure="counter">
      <span className="label">
        <Words text={props.label} />
      </span>
      <span className="counter-figure">
        {Number.isNaN(Number(props.value.replaceAll(",", "")))
          ? t(props.value)
          : localNumeral(language, props.value)}
      </span>
      <span className="counter-meta">
        {[
          props.unit && t(props.unit, props.unitValues),
          props.certainty && t(originWords(props.certainty)),
          props.detail,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </div>
  );
}
