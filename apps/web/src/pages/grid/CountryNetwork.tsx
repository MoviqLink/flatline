import type { ReactElement } from "react";
import type { StateFile } from "@flatline/catalog-types";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { SpatialCoverage } from "../overview/SpatialCoverage.js";
import type { LiveBundleState } from "../overview/useLiveBundle.js";
import { BriefNetwork } from "../overview/BriefNetwork.js";
import { coverageOf, coverageRule } from "../overview/brief.js";

export function CountryNetwork({
  state,
  zone,
  evidence,
}: {
  readonly state: StateFile;
  readonly zone: string;
  readonly evidence: LiveBundleState;
}): ReactElement {
  const { t, language } = useLanguage();
  const coverage = coverageOf(state, zone, language);
  return (
    <section className="country-flow" data-block="network" aria-label={t("Devices")}>
      <BriefNetwork state={state} zone={zone} />
      <section className="flow-card">
        <h3>{t("Coverage of this country")}</h3>
        <p>{coverage.title}</p>
        <SpatialCoverage state={state} zone={zone} evidence={evidence} />
        <details className="flow-detail">
          <summary>{t("Coverage method")}</summary>
          {coverage.sentence} {coverageRule(language)}
        </details>
      </section>
    </section>
  );
}
