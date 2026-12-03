import type { ReactElement } from "react";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { Fact } from "@flatline/catalog-types";
import { shownCredit } from "../copy/credit.js";
import { formatCount } from "../figure/format.js";
import { formatRate } from "./format.js";
import { utcStamp } from "./time.js";

const credit = (id: string): string => {
  const line = WITNESS_REGISTRY.find((w) => w.id === id)?.creditLine;
  return line === undefined ? "Source not on record" : shownCredit(line);
};

/** A value in a row of a list: rounded, with its unit and certainty. Its source opens on demand. */
export function FactText(props: { readonly fact: Fact; readonly digits?: number }): ReactElement {
  const { fact } = props;
  const text =
    props.digits === undefined
      ? formatRate(fact.value)
      : props.digits === 0
        ? formatCount(fact.value)
        : fact.value.toFixed(props.digits);
  return (
    <span className="fact">
      <span className="mono">{text}</span>{" "}
      <span className="small">
        {fact.unit} · {fact.certainty}
      </span>
      <details className="figure-sources">
        <summary>Source</summary>
        {fact.sourceId.map(credit).join("; ")} · {utcStamp(Number(fact.observedAt))}
      </details>
    </span>
  );
}
