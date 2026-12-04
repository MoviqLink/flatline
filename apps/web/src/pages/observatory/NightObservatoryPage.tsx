import { useState, type ReactElement } from "react";
import monitoredJson from "../../../../../scripts/live/zones.json?raw";
import { zoneName } from "../../copy/zone-name.js";
import { useLoadOnce } from "../../data/CatalogContext.js";
import { useFetch } from "../../data/FetchContext.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import type { Language } from "../../i18n/translate.js";
import { useLive } from "../../live/LiveContext.js";
import { Link, useRouter } from "../../router/Router.js";
import { PageHead } from "../../ui/PageHead.js";
import { satelliteCredit } from "../../sources/AdditionalCredits.js";
import { CountryPicker } from "../devices/CountryPicker.js";
import { nightImageUrl } from "../overview/satellite.js";
import { useNightIndex } from "../overview/useNightIndex.js";
import { loadNightReferences, referenceImageUrl } from "./references.js";
import { NightImage } from "./NightImage.js";

const monitored: readonly string[] = JSON.parse(monitoredJson);

export function observatoryCountry(search: string): string {
  const params = new URLSearchParams(search);
  const requested = (params.get("pais") ?? params.get("country") ?? "ES").toUpperCase();
  return monitored.includes(requested) ? requested : "ES";
}

export function observatoryOptions(language: Language) {
  return monitored
    .map((code) => ({ code, name: zoneName(code, language) }))
    .sort((a, b) => a.name.localeCompare(b.name, language));
}

function NightFigure({
  title,
  alt,
  dates,
  src,
  onError,
}: {
  readonly title: string;
  readonly alt: string;
  readonly dates: readonly string[];
  readonly src: string;
  readonly onError: () => void;
}): ReactElement {
  const { language } = useLanguage();
  const formatter = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" });
  return (
    <figure className="night-observatory-figure">
      <figcaption>
        <h2>{title}</h2>
        <ul className="night-observatory-dates">
          {dates.map((date) => (
            <li key={date}>
              <time dateTime={date}>{formatter.format(new Date(date))}</time>
            </li>
          ))}
        </ul>
      </figcaption>
      <NightImage src={src} alt={alt} onError={onError} />
    </figure>
  );
}

export function NightObservatoryPage(): ReactElement {
  const { language } = useLanguage();
  const { search, navigate } = useRouter();
  const zone = observatoryCountry(search);
  return (
    <div className="page night-observatory">
      <PageHead page="satellite" />
      <CountryPicker
        options={observatoryOptions(language)}
        selected={zone}
        onSelect={(code) => navigate("/satelite?pais=" + code)}
      />
      <NightComparison zone={zone} />
    </div>
  );
}

export function NightComparison({ zone }: { readonly zone: string }): ReactElement {
  const { t, language } = useLanguage();
  const fetchImpl = useFetch();
  const { state } = useLive();
  const references = useLoadOnce(loadNightReferences, fetchImpl);
  const images = useNightIndex(state?.reading.generatedAt);
  const [unavailable, setUnavailable] = useState<ReadonlySet<string>>(new Set());

  const country = zoneName(zone, language);
  const latest = images?.[zone];
  const reference = references.status === "ready" ? references.value[zone] : undefined;
  const liveSrc = latest && nightImageUrl(zone, latest.date);
  const refSrc = referenceImageUrl(zone);
  const showLatest = liveSrc !== undefined && !unavailable.has(liveSrc);
  const showReference = reference !== undefined && !unavailable.has(refSrc);
  const failed = (src: string) => setUnavailable((previous) => new Set([...previous, src]));

  return (
    <div className="night-observatory-content">
      <div className="night-observatory-status" role="status">
        {!showLatest && (
          <p>
            {images === null
              ? t("Looking for the latest night image…")
              : t("The live reading has no night image for {country}.", { country })}
          </p>
        )}
        {!showReference && (
          <p>
            {references.status === "loading"
              ? t("Loading the reference…")
              : t("The reference image for {country} is unavailable.", { country })}
          </p>
        )}
      </div>
      {(showLatest || showReference) && (
        <div className="night-observatory-images" data-pair={showLatest && showReference}>
          {showLatest && latest && (
            <NightFigure
              key={liveSrc}
              title={t("Latest night image")}
              alt={t("Latest nighttime satellite image of {country}", { country })}
              dates={[latest.date]}
              src={liveSrc}
              onError={() => failed(liveSrc)}
            />
          )}
          {showReference && reference && (
            <NightFigure
              key={refSrc}
              title={t("Reference · median of three nights")}
              alt={t("Nighttime satellite reference for {country}", { country })}
              dates={reference.dates}
              src={refSrc}
              onError={() => failed(refSrc)}
            />
          )}
        </div>
      )}
      <p className="night-observatory-note">
        {t(
          "The comparison shows brightness in the same area. Clouds and moonlight can change it, so these images alone cannot confirm a loss of electricity.",
        )}
      </p>
      <p className="night-observatory-credit">
        {satelliteCredit} <Link href="/sources#satellite-credits">{t("Credits")}</Link>
      </p>
    </div>
  );
}
