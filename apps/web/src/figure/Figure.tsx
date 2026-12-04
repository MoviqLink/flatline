import { createContext, useContext, type JSX } from "react";
import type { Bin, Certainty, Unit } from "@flatline/catalog-types";
import { percentReading, originWords } from "../copy/readings.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { localNumeral } from "../i18n/translate.js";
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

/** Where a figure prints its observation time: next to it, in a closed "Source" fold, or not at all (value only). */
export type SourcesMode = "inline" | "on-demand" | "value-only";
export const FigureSourcesContext = createContext<SourcesMode>("inline");

export const FIGURE_WITHHELD = "Figure withheld: source missing";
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

export function Figure(props: FigureProps): JSX.Element {
  const { language, t } = useLanguage();
  const sources = useContext(FigureSourcesContext);
  const missing = findMissingField(props);
  if (missing !== null) {
    const message = `Figure is missing required field: ${missing}`;
    if (props.mode === "development") throw new Error(message);
    console.error(message);
    return (
      <span className="figure" data-figure="withheld">
        <span className="figure-value">{t(FIGURE_WITHHELD)}</span>{" "}
        <span className="figure-unit">{t(props.unit)}</span>
      </span>
    );
  }
  const isShare = props.unit === "probability" || props.unit === "share";
  const numeric = localNumeral(language, formatValue(props.value, props.unit));
  const displayed = isShare ? percentReading(props.value) : numeric;
  const unitWords =
    props.unitLabel ??
    (props.unit === "probability" ? "estimated chance" : props.unit === "share" ? "" : props.unit);
  if (sources === "value-only") {
    return (
      <span className="figure" data-figure="ok">
        <span className="figure-value">{displayed}</span>
      </span>
    );
  }
  const flags: string[] = [];
  if (props.provisional === true) flags.push("provisional");
  if (props.hindsight === true) flags.push("hindsight");
  const time = (
    <time className="figure-time" dateTime={toIso(props.observedAt)}>
      {formatUtc(props.observedAt, t)}
    </time>
  );
  const certainty = (
    <span className="figure-certainty">
      {[props.certainty, ...flags].map((flag) => t(flag)).join(" ")}
    </span>
  );
  return (
    <span className="figure" data-figure="ok">
      <span className="figure-value">{displayed}</span> <span>{t(unitWords)}</span>{" "}
      <span className="small">
        {t(originWords(props.certainty))}
        {props.provisional ? ` · ${t("may change")}` : ""}
        {props.hindsight ? ` · ${t("reviewed later")}` : ""}
      </span>
      {sources === "inline" && <span className="small"> {time}</span>}
      <details className="figure-sources">
        <summary>{t("Reading details")}</summary>
        {numeric} <span className="figure-unit">{t(props.unitLabel ?? props.unit)}</span> ·{" "}
        {certainty}
        {sources === "on-demand" && <> · {time}</>}
      </details>
    </span>
  );
}
