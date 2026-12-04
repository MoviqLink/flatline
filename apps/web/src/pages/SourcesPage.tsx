import { useEffect, useState, type ReactElement } from "react";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import { supplementarySource } from "../copy/supplementary-devices.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { useLive } from "../live/LiveContext.js";
import { ArchiveCredits } from "../sources/ArchiveCredits.js";
import { MapCredits, SatelliteCredits, SupplyCredits } from "../sources/AdditionalCredits.js";
import { CreditSection, CreditsIndex, CREDIT_SECTIONS } from "../sources/CreditsIndex.js";
import { NationalCredits } from "../sources/NationalCredits.js";
import { SourcesList } from "../sources/SourcesList.js";
import { readSourcesFile, type SourcesFile } from "../sources/types.js";
import { PageHead } from "../ui/PageHead.js";
import { HowItKnows } from "./method/HowItKnows.js";
import { DistributorCredit } from "./overview/DistributorOutages.js";
import { SourcesNow } from "./overview/SourcesNow.js";
import "../sources/credits.css";

export { SourcesList } from "../sources/SourcesList.js";
export { ISC_NOTICE, NATURAL_EARTH_CREDIT } from "../sources/AdditionalCredits.js";

const GRID = WITNESS_REGISTRY.filter(({ signals }) =>
  signals.some(({ family }) => family === "grid" || family === "grid-frequency"),
);
const DEVICES = WITNESS_REGISTRY.filter(
  (entry) => !GRID.includes(entry) && (entry.kind === "device" || entry.kind === "heartbeat"),
);
const INTERNET = WITNESS_REGISTRY.filter(
  (entry) => !GRID.includes(entry) && !DEVICES.includes(entry),
);

export function SourcesPage({ fetchImpl }: { fetchImpl?: typeof fetch }): ReactElement {
  const { t } = useLanguage();
  const { state, now } = useLive();
  const distributors = Object.entries(state?.distributorOutages ?? {});
  const [sources, setSources] = useState<SourcesFile | null>(null);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const target = document.getElementById(window.location.hash.slice(1));
    target?.scrollIntoView?.({ block: "start" });
  }, []);
  useEffect(() => {
    const doFetch = fetchImpl ?? globalThis.fetch?.bind(globalThis);
    if (!doFetch) {
      setSettled(true);
      return;
    }
    let live = true;
    doFetch("/sources.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: unknown) => {
        if (live) setSources(readSourcesFile(j));
      })
      .catch(() => undefined)
      .finally(() => {
        if (live) setSettled(true);
      });
    return () => {
      live = false;
    };
  }, [fetchImpl]);
  const sourceProps = { sources, settled, sourceTimes: state?.sources };
  return (
    <div className="page credits-page">
      <PageHead page="sources" />
      <div className="credits-layout">
        <CreditsIndex />
        <div className="credits-sections">
          <CreditSection section={CREDIT_SECTIONS.internet}>
            <p className="lede">
              {t(
                "Flatline publishes its own results from IODA and RIPEstat with source credits and omits the original series.",
              )}
            </p>
            <SourcesList entries={INTERNET} {...sourceProps} />
          </CreditSection>
          <CreditSection section={CREDIT_SECTIONS.devices}>
            <SourcesList entries={DEVICES} {...sourceProps} />
            <h3>{t("Other device networks")}</h3>
            <ul className="rows">
              {Object.values(supplementarySource).map((source) => (
                <li key={source.label}>
                  <strong>{t(source.label)}</strong> · {source.credit} · {t(source.licence)}
                </li>
              ))}
            </ul>
          </CreditSection>
          <CreditSection section={CREDIT_SECTIONS.electricity}>
            <SourcesList entries={GRID} {...sourceProps} />
            {distributors.length > 0 && (
              <div>
                <h3>{t("Distributor reports")}</h3>
                {distributors.map(([zone, report]) => (
                  <DistributorCredit key={zone} report={report} />
                ))}
              </div>
            )}
            <SupplyCredits />
            <NationalCredits />
          </CreditSection>
          <CreditSection section={CREDIT_SECTIONS.archive}>
            <ArchiveCredits />
          </CreditSection>
          <CreditSection section={CREDIT_SECTIONS.satellite}>
            <SatelliteCredits />
          </CreditSection>
          <CreditSection section={CREDIT_SECTIONS.maps}>
            <MapCredits
              osmUrl={sources?.witnesses.find(({ id }) => id === "openstreetmap")?.ownerUrl}
            />
          </CreditSection>
          <div className="credit-section" id={CREDIT_SECTIONS.method.id}>
            <HowItKnows />
            {state !== null && <SourcesNow state={state} now={now} />}
          </div>
        </div>
      </div>
    </div>
  );
}
