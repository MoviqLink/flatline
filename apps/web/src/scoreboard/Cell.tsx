import type { ReactElement } from "react";
import type { ScoreboardFact } from "@flatline/catalog-types";
import { Figure } from "../figure/Figure.js";
import type { FigureMode } from "../shell/figure-mode.js";
import { BOUNDED_NOT_VERIFIED_LABEL, NOT_RECORDED, UPPER_BOUND_LABEL } from "./words.js";

export function isFactLike(x: unknown): x is ScoreboardFact {
  return (
    typeof x === "object" &&
    x !== null &&
    !Array.isArray(x) &&
    typeof (x as { value?: unknown }).value === "number"
  );
}

/** A Fact through Figure, with its rate flags as words. Certainty and source come from the file. */
export function FactFigure(props: {
  readonly fact: ScoreboardFact;
  readonly mode: FigureMode;
}): ReactElement {
  const { fact, mode } = props;
  return (
    <span className="scoreboard-fact">
      {fact.isUpperBound === true ? (
        <span className="scoreboard-flag">{UPPER_BOUND_LABEL}</span>
      ) : null}{" "}
      {fact.boundedNotVerified === true ? (
        <span className="scoreboard-flag">{BOUNDED_NOT_VERIFIED_LABEL}</span>
      ) : null}{" "}
      <Figure
        value={fact.value}
        unit={fact.unit}
        sourceId={fact.sourceId}
        observedAt={fact.observedAt}
        retrievedAt={fact.retrievedAt}
        certainty={fact.certainty}
        mode={mode}
      />
    </span>
  );
}

/** Any value of the file. A string such as "not run" is shown as written, never as a zero. */
export function Cell(props: { readonly value: unknown; readonly mode: FigureMode }): ReactElement {
  const { value, mode } = props;
  if (isFactLike(value)) return <FactFigure fact={value} mode={mode} />;
  if (typeof value === "string") return <span>{value}</span>;
  if (typeof value === "number") return <span className="mono">{String(value)}</span>;
  if (typeof value === "boolean") return <span>{value ? "yes" : "no"}</span>;
  if (value === null || value === undefined) return <span>{NOT_RECORDED}</span>;
  return <span className="mono">{JSON.stringify(value)}</span>;
}
