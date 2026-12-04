import { useState, type ReactElement } from "react";
import type { StateFile } from "@flatline/catalog-types";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { TerritoryMap } from "../devices/TerritoryMap.js";
import { LiveTerritoryMap } from "../devices/LiveTerritoryMap.js";
import { BriefDrops } from "../overview/BriefDrops.js";
import { BriefSatellite } from "../overview/BriefSatellite.js";
import { LiveSheet } from "../overview/LiveSheet.js";
import type { LiveBundleState } from "../overview/useLiveBundle.js";
import { CountryNetwork } from "./CountryNetwork.js";
import { NationalSourceCounts } from "./NationalSourceCounts.js";
import { PowerAtTime } from "./PowerAtTime.js";

export function NodePanel({
  state,
  zone,
  evidence,
  liveMap,
}: {
  readonly state: StateFile | null;
  readonly zone: string;
  readonly evidence: LiveBundleState;
  readonly liveMap: boolean;
}): ReactElement {
  const { t } = useLanguage();
  const [selectedTime, setTime] = useState<number | null>(null);
  const country = state?.zones[zone];
  const localEvidence =
    evidence.status === "ready" && evidence.bundle.generatedAt !== state?.reading.generatedAt
      ? { status: "failed" as const }
      : evidence;
  return (
    <div className="node-panel">
      <div className="node-map-panel">
        {liveMap ? (
          <LiveTerritoryMap zone={zone} onReadingTime={setTime} />
        ) : (
          <TerritoryMap fixedZone={zone} evidence={localEvidence} onReadingTime={setTime} />
        )}
        {selectedTime !== null && <PowerAtTime grid={state?.grid[zone]} time={selectedTime} />}
      </div>
      {state && country && (
        <>
          <CountryNetwork state={state} zone={zone} evidence={localEvidence} />
          <dl className="flow-card country-connections" data-block="connections">
            <dt>{t("Connection history")}</dt>
            <BriefDrops drops={state.drops?.[zone]} window={state.reading.window} />
          </dl>
        </>
      )}
      <NationalSourceCounts zone={zone} />
      <BriefSatellite zone={zone} refreshKey={state?.reading.generatedAt} />
      {country && <LiveSheet zone={zone} line={country.line} bundle={localEvidence} />}
    </div>
  );
}
