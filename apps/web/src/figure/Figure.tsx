import { createContext, useContext, type JSX } from "react";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { Bin, Certainty, Unit } from "@flatline/catalog-types";
import { shownCredit } from "../copy/credit.js";
import { formatValue } from "./format.js";
import { formatUtc, toIso } from "./instant.js";

export { toInstant } from "./instant.js";

export interface FigureProps {
  readonly value: number;
  readonly unit: Unit;
  readonly sourceId: readonly string[];
  readonly observedAt: Bin | string;
  readonly retrievedAt: Bin | string;
  readonly certainty: Certainty | string;
  readonly provisional?: boolean;
  readonly hindsight?: boolean;
  /** Optional words printed in place of the engine's unit string, for example "expected". The Fact is unchanged. */
  readonly unitLabel?: string;
  /** Injected. Never read from import.meta.env inside the component. */
  readonly mode: "development" | "production";
}

/** Where a figure prints its source: next to it, in a closed "Source" fold, or not at all (value only). */
export type SourcesMode = "inline" | "on-demand" | "value-only";
export const FigureSourcesContext = createContext<SourcesMode>("inline");

export const FIGURE_WITHHELD = "Figure withheld: source missing";
const SOURCE_NOT_ON_RECORD = "Source not on record";
const CERTAINTIES: readonly string[] = ["official", "measured", "inferred", "reference"];

export function findMissingField(props: FigureProps): string | null {
  if (
    !Array.isArray(props.sourceId) ||
    props.sourceId.length === 0 ||
    props.sourceId.some((id) => typeof id !== "string" || id.trim() === "")
  ) {
    return "sourceId";
  }
  if (!CERTAINTIES.includes(props.certainty)) return "certainty";
  return null;
}

function creditLine(id: string): string {
  const line = WITNESS_REGISTRY.find((entry) => entry.id === id)?.creditLine;
  return line === undefined ? SOURCE_NOT_ON_RECORD : shownCredit(line);
}

export function Figure(props: FigureProps): JSX.Element {
  const sources = useContext(FigureSourcesContext);
  const missing = findMissingField(props);
  if (missing !== null) {
    const message = `Figure is missing required field: ${missing}`;
    if (props.mode === "development") throw new Error(message);
    console.error(message);
    return (
      <span className="figure" data-figure="withheld">
        <span className="figure-value">{FIGURE_WITHHELD}</span>{" "}
        <span className="figure-unit">{props.unit}</span>
      </span>
    );
  }
  if (sources === "value-only") {
    return (
      <span className="figure" data-figure="ok">
        <span className="figure-value">{formatValue(props.value, props.unit)}</span>
      </span>
    );
  }
  const flags: string[] = [];
  if (props.provisional === true) flags.push("provisional");
  if (props.hindsight === true) flags.push("hindsight");
  const source = <span className="figure-source">{props.sourceId.map(creditLine).join("; ")}</span>;
  const time = (
    <time className="figure-time" dateTime={toIso(props.observedAt)}>
      {formatUtc(props.observedAt)}
    </time>
  );
  const certainty = (
    <span className="figure-certainty">{[props.certainty, ...flags].join(" ")}</span>
  );
  return (
    <span className="figure" data-figure="ok">
      <span className="figure-value">{formatValue(props.value, props.unit)}</span>{" "}
      <span className="figure-unit">{props.unitLabel ?? props.unit}</span>{" "}
      {sources === "inline" ? (
        <>
          {source} {time} {certainty}
        </>
      ) : (
        <>
          {certainty}{" "}
          <details className="figure-sources">
            <summary>Source</summary>
            {source} {time}
          </details>
        </>
      )}
    </span>
  );
}
