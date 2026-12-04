import { useEffect, useState, type ReactElement } from "react";
import { zoneName } from "../copy/zone-name.js";
import { useFetch } from "../data/FetchContext.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { fetchAtlasIndex } from "../pages/devices/world-atlas-data.js";
import { NationalSourceCounts } from "../pages/grid/NationalSourceCounts.js";

export function NationalCredits(): ReactElement | null {
  const { t, language } = useLanguage();
  const fetcher = useFetch();
  const [zones, setZones] = useState<string[]>([]);
  const [zone, setZone] = useState("");
  useEffect(() => {
    if (!["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)) return;
    let active = true;
    void fetchAtlasIndex(fetcher).then(
      (index) => {
        if (active && index) setZones(index.countries.map(({ countryCode }) => countryCode));
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [fetcher]);
  if (zones.length === 0) return null;
  const countries = zones.map((code) => ({ code, name: zoneName(code, language) }));
  countries.sort((a, b) => a.name.localeCompare(b.name, language));
  return (
    <section id="national-credits">
      <h3>{t("National data providers")}</h3>
      <label>
        {t("Country")}{" "}
        <select value={zone} onChange={(event) => setZone(event.target.value)}>
          <option value="">{t("Choose a country")}</option>
          {countries.map(({ code, name }) => (
            <option value={code} key={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {zone !== "" && <NationalSourceCounts zone={zone} providers />}
    </section>
  );
}
