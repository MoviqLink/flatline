import type { ReactElement } from "react";
import type { FamilyId, ZoneResult } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { Figure, type FigureProps } from "../figure/Figure.js";
import { disagreementView, UNREACHABLE_SENTENCE, witnessStatus } from "./view-model.js";

const ROUTES_WORDS: Readonly<Record<ZoneResult["witnesses"]["routesStatus"], string>> = {
  intact: "intact",
  not_intact: "not intact",
  no_data: "no data",
};

/** Every family named in any list, in the order the engine lists them, without repeats. */
export function listedFamilies(w: ZoneResult["witnesses"]): readonly FamilyId[] {
  const all = [w.used, w.stale, w.unreachable, w.noBaseline, w.baselineTooShort, w.noSpread].flat();
  return [...new Set(all)];
}

function count(result: ZoneResult, value: number, unitLabel: string): FigureProps {
  const { sourceId, observedAt, retrievedAt } = result.fusedDarkShare;
  return {
    value,
    unit: "count",
    unitLabel,
    sourceId,
    observedAt,
    retrievedAt,
    certainty: "inferred",
    mode: "production",
  };
}

function Hatch(): ReactElement {
  return (
    <svg className="stale-hatch" width="16" height="12" aria-hidden="true" focusable="false">
      <path d="M-2 12 L6 0 M4 12 L12 0 M10 12 L18 0" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

export function WitnessStatusList(props: {
  readonly result: ZoneResult | undefined;
  readonly mode: FigureProps["mode"];
}): ReactElement {
  const { t } = useLanguage();
  const { result, mode } = props;
  const families = result === undefined ? [] : listedFamilies(result.witnesses);
  if (result === undefined || families.length === 0) {
    return (
      <section data-panel="witness-status" aria-labelledby="ws-h">
        <h4 id="ws-h">{t("Witnesses")}</h4>
        <p>{t("No witnesses here")}</p>
      </section>
    );
  }
  const prov = result.provisional;
  return (
    <section data-panel="witness-status" aria-labelledby="ws-h">
      <h4 id="ws-h">{t("Witnesses")}</h4>
      <ul>
        {families.map((family) => {
          const status = witnessStatus(family, result.witnesses);
          const base = result.baselines[family];
          return (
            <li key={family} data-family={family} data-status={status ?? ""}>
              <span className="family-name">{family}</span>:{" "}
              <span data-status-word>{status === null ? "" : t(status)}</span>
              {status === "unreachable" && (
                <span>
                  {" "}
                  {t("({status}; this is not evidence of an outage)", {
                    status: t(UNREACHABLE_SENTENCE),
                  })}
                </span>
              )}
              {status === "stale" && (
                <>
                  {" "}
                  <Hatch /> <span>{t("(no evidence from this witness)")}</span>
                </>
              )}
              {base !== undefined && (
                <span data-baseline>
                  {" "}
                  {t(
                    base.weeks === 1
                      ? "Baseline: {kind}, {count} week"
                      : "Baseline: {kind}, {count} weeks",
                    {
                      kind: t(base.kind === "hour_of_week" ? "hour of week" : "same day"),
                      count: base.weeks,
                    },
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {result.supportingFamilies.length > 0 && (
        <p data-panel="support">
          {t("Supporting:")}{" "}
          <Figure
            {...count(result, result.supportingBlocks.length, "independent blocks")}
            provisional={prov}
            mode={mode}
          />
          ;{" "}
          <Figure
            {...count(result, result.supportingFamilies.length, "families")}
            provisional={prov}
            mode={mode}
          />{" "}
          ({result.supportingFamilies.join(", ")})
        </p>
      )}
      {disagreementView(result).map((d) => (
        <p key={d.families.join("|")} data-panel="disagreement">
          {t("{first} and {second} disagree:", { first: d.families[0], second: d.families[1] })}{" "}
          {d.families[0]} <Figure {...d.a} provisional={prov} mode={mode} />; {d.families[1]}{" "}
          <Figure {...d.b} provisional={prov} mode={mode} />.
        </p>
      ))}
      <p data-panel="routes">
        {t("Routes:")} {t(ROUTES_WORDS[result.witnesses.routesStatus])}
      </p>
    </section>
  );
}
