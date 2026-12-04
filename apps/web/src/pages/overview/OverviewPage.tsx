import { useState, type ReactElement } from "react";
import type { StateLevel } from "@flatline/catalog-types";
import watchListJson from "../../../../../scripts/live/zones.json?raw";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useLive } from "../../live/LiveContext.js";
import { zoneName } from "../../copy/zone-name.js";
import { utcClock } from "../../ui/time.js";
import { IncidentMap } from "./IncidentMap.js";
import { ZoneBrief } from "./ZoneBrief.js";
import { ZoneList } from "./ZoneList.js";
import { Words } from "../../copy/word-rule.js";
import { PAGE_TEXT } from "../../copy/pages.js";
import "./incidents.css";

const MONITORED: readonly string[] = JSON.parse(watchListJson);
const LEGEND = [
  ["none", "Stable"],
  ["watch", "Watch"],
  ["confirmed", "Confirmed"],
  ["no_reading", "No reading"],
] as const;

export function OverviewPage(): ReactElement {
  const { t, language } = useLanguage();
  const { state, view } = useLive();
  const [selected, setSelected] = useState<string | null>(null);
  const levels = new Map<string, StateLevel>(MONITORED.map((id) => [id, "no_reading"]));
  for (const zone of view.zones) levels.set(zone.code, zone.greyed ? "no_reading" : zone.level);
  const codes = [...levels.keys()].sort((a, b) =>
    zoneName(a, language).localeCompare(zoneName(b, language), language),
  );
  const stale = view.freshness === "stale";
  const { generatedAt } = view;

  return (
    <div className="page incidents-page">
      <header className="incidents-header">
        <div>
          <h1>{t("World power grid")}</h1>
          <p data-opening>{t(PAGE_TEXT.incidents.opening)}</p>
        </div>
        <div className="incidents-reading">
          <span className="status-pill" data-kind={view.pill.kind}>
            {view.pill.text}
          </span>
          {generatedAt !== null && (
            <time dateTime={new Date(generatedAt * 1000).toISOString()}>
              {t("Latest reading: {time}", { time: utcClock(generatedAt) })}
            </time>
          )}
        </div>
      </header>
      <section className="incidents-world" aria-label={t("Monitored countries")}>
        <IncidentMap levels={levels} selected={selected} onSelect={setSelected} />
        <div className="incident-controls">
          <ul className="incident-legend" aria-label={t("Map legend")}>
            {LEGEND.map(([level, word]) => (
              <li key={level} data-level={level}>
                {t(word)}
              </li>
            ))}
          </ul>
          <label>
            {t("Choose a country")}
            <select
              value={selected ?? ""}
              onChange={(e) => setSelected(e.currentTarget.value || null)}
            >
              <option value="">{t("Select a country")}</option>
              {codes.map((code) => (
                <option key={code} value={code}>
                  {zoneName(code, language)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      {selected && state?.zones[selected] && (
        <ZoneBrief state={state} zone={selected} stale={stale} />
      )}
      <section className="incident-list">
        <h2>{t("{count} countries monitored", { count: levels.size })}</h2>
        <p className="small" role="status">
          <Words text={view.heroSentence} literal />
        </p>
        <ZoneList codes={codes} zones={view.zones} selected={selected} onSelect={setSelected} />
      </section>
    </div>
  );
}
