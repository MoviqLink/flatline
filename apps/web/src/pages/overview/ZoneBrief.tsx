import { useEffect, useRef, type ReactElement } from "react";
import type { StateFile } from "@flatline/catalog-types";
import { zoneName } from "../../copy/zone-name.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { LevelChip } from "../../ui/Chip.js";
import { utcClock, utcStamp } from "../../ui/time.js";
import { BriefPower } from "./BriefPower.js";
import { NodePanel } from "../grid/NodePanel.js";
import { BriefHistory } from "./BriefHistory.js";
import { CountryWeather } from "../devices/CountryWeather.js";
import { TerritoryMap } from "../devices/TerritoryMap.js";
import { DistributorOutages } from "./DistributorOutages.js";
import { useLiveBundle } from "./useLiveBundle.js";
import "../grid/country-dashboard.css";
import "../grid/country-flow.css";
import "../grid/country-readings.css";

/** Both the directory and the overview open this same country dashboard. */
export function ZoneBrief({
  state,
  zone,
  stale,
  standalone = false,
}: {
  readonly state: StateFile | null;
  readonly zone: string;
  readonly stale: boolean;
  readonly standalone?: boolean;
}): ReactElement {
  const { t, language } = useLanguage();
  const country = state?.zones[zone];
  const liveMap = zone === "AT";
  const evidence = useLiveBundle(Boolean(country), state?.reading.generatedAt);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!standalone) ref.current?.scrollIntoView?.({ block: "start" });
    else if (location.hash === "#country-devices")
      ref.current?.querySelector("#country-devices")?.scrollIntoView?.({ block: "start" });
  }, [standalone, zone]);
  const name = zoneName(zone, language, country?.name ?? zone);
  const report = state?.distributorOutages?.[zone];
  const Heading = standalone ? "h1" : "h2";
  const Topic = standalone ? "h2" : "h3";
  return (
    <section
      ref={ref}
      className="live-sheet"
      data-panel="brief"
      aria-label={t("Summary of {name}", { name })}
    >
      <header className="country-heading">
        <Heading>{name}</Heading>
        <div>
          <LevelChip level={country?.level ?? "no_reading"} grey={Boolean(country) && stale} />
          {country && (
            <time dateTime={new Date(country.bin * 1000).toISOString()}>
              {t("Latest reading: {time}", {
                time: stale ? utcStamp(country.bin) : utcClock(country.bin),
              })}
            </time>
          )}
        </div>
      </header>
      <div className="country-content">
        <section className="country-topic" aria-labelledby="country-power">
          <Topic id="country-power">{t("Power grid")}</Topic>
          <BriefPower state={state} zone={zone} />
          <CountryWeather state={state} zone={zone} />
          {report && <DistributorOutages report={report} stale={stale} />}
          <BriefHistory
            key={zone}
            zone={zone}
            deviceHistory={<TerritoryMap fixedZone={zone} archiveOnly evidence={evidence} />}
          />
        </section>
        <section className="country-topic" aria-labelledby="country-devices">
          <Topic id="country-devices">{t("Flatline node network")}</Topic>
          <NodePanel key={zone} state={state} zone={zone} evidence={evidence} liveMap={liveMap} />
        </section>
      </div>
    </section>
  );
}
