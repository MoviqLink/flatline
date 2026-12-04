import type { ReactElement } from "react";
import type { CatalogEntry } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { translator, type Language } from "../i18n/translate.js";
import { zoneName } from "../copy/zone-name.js";
import { SIMULATION_LABEL } from "../copy/copy.js";
import { Link } from "../router/Router.js";
import { isoToEpoch, zoneLabel } from "../time/labels.js";

const VERDICT_WORDS: Readonly<Record<CatalogEntry["verdict"], string>> = {
  match: "Matches the verified account",
  differs: "Differs from the verified account",
  "no-precise-source": "No precise source for the verified account",
};

/** Onset in UTC, with the local time of the first affected zone beside it. */
export function onsetText(entry: CatalogEntry, language: Language = "en"): string {
  const iso = entry.verifiedOnsetUtc ?? entry.assumedOnsetUtc;
  const epoch = isoToEpoch(iso);
  if (epoch === null) return translator(language)("Onset not readable");
  const first = entry.zones[0];
  const tz = first === undefined ? undefined : entry.zoneTimeZones[first];
  const date = new Date(epoch * 1000).toISOString().slice(0, 10);
  return `${date} ${zoneLabel(epoch, tz ?? "UTC")}`;
}

export function CatalogueRow(props: { readonly entry: CatalogEntry }): ReactElement {
  const { entry } = props;
  const { t, language } = useLanguage();
  const label = entry.verifiedOnsetUtc === null ? "Assumed onset" : "Verified onset";
  return (
    <li className="catalogue-row">
      <Link href={`/replay/${encodeURIComponent(entry.id)}`}>
        <span className="row-name">{t(entry.name)}</span>
        {entry.kind === "simulation" ? (
          <span className="row-simulation"> {t(SIMULATION_LABEL)}</span>
        ) : null}
        <span className="row-zones">
          {" "}
          {entry.zones
            .map((zone) => (language === "es" ? zoneName(zone, language) : zone))
            .join(", ")}
        </span>
        <span className="row-onset">
          {" "}
          {t(label)}: {onsetText(entry, language)}
        </span>
        <span className="row-verdict"> {t(VERDICT_WORDS[entry.verdict])}</span>
        <span className="row-certainty"> {t("reference")}</span>
      </Link>
    </li>
  );
}
