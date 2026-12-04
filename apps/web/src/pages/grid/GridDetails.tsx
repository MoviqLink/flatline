import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { utcStamp } from "../../ui/time.js";
import { type GridEntry, gridDetails } from "./grid-details.js";
import { PowerValue, ReadingInfo } from "./GridReading.js";
import { commonOrigin, fuelColor } from "./mix-rows.js";
import "./generation-mix.css";
import "./grid-details.css";

const explanations = {
  demand: "How much electricity was being used at the time.",
  frequency: "The operating frequency of the grid named above.",
  forecast: "How much electricity the operator expected people and businesses to use.",
  deviation: "Measured demand minus the forecast.",
  carbon: "Estimated CO₂ emissions per kilowatt-hour of electricity generated.",
  batteryCharge: "Power that batteries were drawing from the grid.",
  batteryDischarge: "Power that batteries were supplying to the grid.",
  balance: "The gap between demand and the published figures for supply, storage and exchanges.",
} as const;

export function GridDetails({
  grid,
  hideDemand = false,
}: {
  readonly grid: GridEntry;
  readonly hideDemand?: boolean;
}): ReactElement | null {
  const { t } = useLanguage();
  const { metrics, energy, installed, wholeUk, updatedAt } = gridDetails(grid);
  const visible = metrics.filter(({ key }) => !hideDemand || key !== "demand");
  if (visible.length === 0 && energy === null && installed.length === 0) return null;
  const capacityOrigin = commonOrigin(installed);
  return (
    <details className="card flow-card fold" data-grid-details>
      <summary>{t("More electricity figures")}</summary>
      {(visible.length > 0 || energy !== null) && (
        <dl className="grid-reading-cards">
          {visible.map(({ key, label, fact }) => (
            <div key={key}>
              <dt>{t(label)}</dt>
              <dd>
                <PowerValue fact={fact} />
                <p className="grid-metric-description">
                  {t(
                    key !== "exchange"
                      ? explanations[key]
                      : fact.value > 0
                        ? "More electricity imported than exported."
                        : fact.value < 0
                          ? "More electricity exported than imported."
                          : "Imports and exports were balanced.",
                  )}
                  {label === "Net commercial exchange" &&
                    " " + t("Based on scheduled electricity trades.")}
                </p>
                <ReadingInfo fact={fact} />
              </dd>
            </div>
          ))}
          {energy !== null && (
            <div>
              <dt>{t("Electricity recorded")}</dt>
              <dd>
                <PowerValue fact={energy.used} />
                <p className="grid-metric-description">
                  {t("{hours} of 48 hours covered from {start}.", {
                    hours: Math.round(energy.covered.value / 36) / 100,
                    start: utcStamp(energy.since),
                  })}
                </p>
                <ReadingInfo fact={energy.used} />
              </dd>
            </div>
          )}
        </dl>
      )}
      {installed.length > 0 && (
        <details className="fold grid-installed-power">
          <summary>
            {t(wholeUk ? "Installed power in the United Kingdom" : "Installed power")}
          </summary>
          <p className="grid-metric-description">
            {t("How much power the registered installations can deliver, by technology.")}
          </p>
          <dl className="power-source-grid">
            {installed.map(({ name, power }) => (
              <div key={name} style={{ borderBlockStartColor: `var(${fuelColor(name)})` }}>
                <dt>{t(name)}</dt>
                <dd>
                  <PowerValue fact={{ ...power, unit: "megawatts" }} />
                  {capacityOrigin === undefined && <ReadingInfo fact={power} capacity />}
                </dd>
              </div>
            ))}
          </dl>
          {capacityOrigin && <ReadingInfo fact={capacityOrigin} capacity />}
          {updatedAt != null && (
            <p className="small">{t("Source updated {time}", { time: utcStamp(updatedAt) })}</p>
          )}
        </details>
      )}
    </details>
  );
}
