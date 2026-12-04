import { useState, type ReactElement } from "react";
import type { StateFile } from "@flatline/catalog-types";
import { zoneName } from "../../copy/zone-name.js";
import { formatCount } from "../../figure/format.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { localNumeral } from "../../i18n/translate.js";
import { countryDevices } from "../../live/country-devices.js";
import { CountryWeather } from "./CountryWeather.js";
import { CountryPicker } from "./CountryPicker.js";
import "./zone-bars.css";
import { Bar } from "../../ui/Bar.js";
import { formatPercent } from "../../ui/format.js";

/** A share below one is never printed as 100 %: it is rounded down to 99 % at most. */
export const reportingPercent = (share: number): string =>
  formatPercent(share < 1 ? Math.min(share, 0.99) : share);

export function ZoneBars({ state }: { readonly state: StateFile }): ReactElement | null {
  const { language, t } = useLanguage();
  const [selected, setSelected] = useState("");
  const count = (value: number): string => localNumeral(language, formatCount(value));
  const names = Object.entries(state.zones)
    .map(([code, value]) => ({ code, name: zoneName(code, language, value.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, language));
  const country = names.find(({ code }) => code === selected) ?? names[0];
  if (!country) return null;
  const { local, totals } = countryDevices(state, country.code);
  return (
    <div className="card zone-bars">
      <header className="zone-bars-header">
        <div>
          <h3>{country.name}</h3>
          {totals && totals.expected > 0 && (
            <p className="small zone-country-total">
              {t("{reporting} of {expected} reporting", {
                reporting: count(totals.reported),
                expected: count(totals.expected),
              })}
            </p>
          )}
        </div>
        <CountryPicker selected={country.code} options={names} onSelect={setSelected} />
      </header>
      <section data-device-country={country.code} aria-live="polite">
        {totals === null ? (
          <p>{t("No local device count is available.")}</p>
        ) : (
          <ul className="rows">
            {local.map(({ id, label, count: familyCount }) => {
              const expected = familyCount.expected.value;
              const reporting = familyCount.reported.value;
              const share = expected > 0 ? reporting / expected : null;
              return (
                <li key={id} className="zone-device-row">
                  <span className="small">{t(label)}</span>
                  {share !== null && (
                    <Bar
                      share={share}
                      label="{family} reporting in {zone}"
                      labelValues={{ family: t(label), zone: country.name }}
                    />
                  )}
                  <span className="mono small">
                    {share === null
                      ? t("No listed devices")
                      : t("{reporting} of {expected} reporting · {share}", {
                          reporting: count(reporting),
                          expected: count(expected),
                          share: reportingPercent(share),
                        })}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <CountryWeather state={state} zone={country.code} />
    </div>
  );
}
