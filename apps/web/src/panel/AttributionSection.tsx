import type { ReactElement } from "react";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { ZoneResult } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { KindLabel } from "../copy/word-rule.js";
import { Figure, type FigureProps } from "../figure/Figure.js";
import { zoneLabel } from "../time/labels.js";
import { attributionView, kindWording } from "./view-model.js";

// Grid demand families are those whose signals give evidence; frequency families are those whose
// signals serve a synchronous area. Both come from the registry, so no family id is listed here.
const GRID_FAMILIES: ReadonlySet<string> = new Set(
  WITNESS_REGISTRY.flatMap((entry) =>
    entry.kind === "level"
      ? entry.signals.filter((s) => s.evidence || s.servesZones !== undefined).map((s) => s.family)
      : [],
  ),
);

function figureOf(result: ZoneResult, value: number, unitLabel: string): FigureProps {
  const { sourceId, observedAt, retrievedAt } = result.pOutage;
  return {
    value,
    unit: "ratio",
    unitLabel,
    sourceId,
    observedAt,
    retrievedAt,
    certainty: "inferred",
    mode: "production",
  };
}

/** Shown at watch or confirmed only. The kind label is the engine's, verbatim. */
export function AttributionSection(props: {
  readonly result: ZoneResult;
  readonly timeZone: string;
  readonly mode: FigureProps["mode"];
}): ReactElement | null {
  const { t } = useLanguage();
  const { result, timeZone, mode } = props;
  const view = attributionView(result);
  if (view === null) return null;
  const a = result.attribution;
  const kind = kindWording(result);
  const prov = result.provisional;
  const grid = result.witnesses.used.filter((f) => GRID_FAMILIES.has(f));
  return (
    <section data-panel="attribution" aria-labelledby="attr-h">
      <h4 id="attr-h">{t("Attribution")}</h4>
      <p data-attr="kind">{kind === null ? null : <KindLabel text={kind.text} />}</p>
      <p data-attr="statistic">
        <Figure {...figureOf(result, a.statistic, "statistic")} provisional={prov} mode={mode} />{" "}
        {t("between")}{" "}
        <Figure
          {...figureOf(result, a.lowerThreshold, "lower threshold")}
          provisional={prov}
          mode={mode}
        />{" "}
        {t("and")}{" "}
        <Figure
          {...figureOf(result, a.upperThreshold, "upper threshold")}
          provisional={prov}
          mode={mode}
        />
      </p>
      <p data-attr="decision">
        {view.decided
          ? t("Decided at {time}", { time: zoneLabel(view.decidedAt, timeZone) })
          : t(view.decision)}
      </p>
      <p data-attr="grid">
        {t("Grid evidence:")} {grid.length === 0 ? t("none used") : grid.join(", ")}
      </p>
      <p data-attr="routes">
        {t("Routes:")} {t(result.witnesses.routesStatus.replace("_", " "))}
      </p>
      {a.attributionCalibration === "uncalibrated" && (
        <p data-attr="calibration">{t("uncalibrated")}</p>
      )}
    </section>
  );
}
