import type { ReactElement } from "react";
import { Words } from "../copy/word-rule.js";

/** A counter: label in --signal, figure in --light, unit and certainty small beside it. */
export function Counter(props: {
  readonly label: string;
  readonly value: string;
  readonly unit?: string;
  readonly certainty?: string;
  readonly detail?: string;
}): ReactElement {
  return (
    <div className="counter" data-figure="counter">
      <span className="label">
        <Words text={props.label} />
      </span>
      <span className="counter-figure">{props.value}</span>
      <span className="counter-meta">
        {[props.unit, props.certainty, props.detail].filter(Boolean).join(" · ")}
      </span>
    </div>
  );
}
