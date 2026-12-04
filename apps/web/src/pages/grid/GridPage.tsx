import { useState, type ReactElement } from "react";
import watchListJson from "../../../../../scripts/live/zones.json?raw";
import { zoneName } from "../../copy/zone-name.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useLive } from "../../live/LiveContext.js";
import { Link } from "../../router/Router.js";
import { LEVEL_WORDS } from "../../ui/Chip.js";
import { PageHead } from "../../ui/PageHead.js";
import "./country-directory.css";

const watchList: string[] = JSON.parse(watchListJson);

const searchable = (text: string): string =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export { ageOf, lateNote, NO_REFERENCE } from "./feeds.js";

export function GridPage(): ReactElement {
  const { t, language } = useLanguage();
  const { state, view, loading } = useLive();
  const [query, setQuery] = useState("");
  const codes = [...new Set([...watchList, ...Object.keys(state?.zones ?? {})])];
  const countries = codes
    .map((code) => ({ code, name: zoneName(code, language, state?.zones[code]?.name ?? code) }))
    .sort((a, b) => a.name.localeCompare(b.name, language));
  const needle = searchable(query);
  const matched = countries.filter(
    ({ name, code }) => searchable(name).includes(needle) || code.toLowerCase() === needle,
  );
  return (
    <div className="page">
      <PageHead page="grid" />
      {!state && !loading && (
        <p role="status">
          {t("Readings are unavailable. You can still browse the monitored countries.")}
        </p>
      )}
      <section aria-label={t("Country directory")}>
        <div className="country-toolbar">
          <h2>{t("{count} countries monitored", { count: codes.length })}</h2>
          <label>
            {t("Search countries")}
            <input type="search" value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
          </label>
        </div>
        {matched.length === 0 && <p role="status">{t("No countries match your search.")}</p>}
        <ul className="country-directory">
          {matched.map(({ code, name }) => {
            const level =
              view.freshness === "fresh"
                ? (state?.zones[code]?.level ?? "no_reading")
                : "no_reading";
            const status = t(LEVEL_WORDS[level]);
            return (
              <li key={code}>
                <Link href={"/grid/" + code} aria-description={status}>
                  <span className="country-directory-name">
                    <span
                      className="country-directory-signal"
                      data-level={level}
                      title={status}
                      aria-hidden="true"
                    />
                    {name}
                  </span>
                  <span className="country-code" aria-hidden="true">
                    {code} <span>›</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
