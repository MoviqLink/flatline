import { useEffect, useState, type ReactElement } from "react";
import type { StateFile } from "@flatline/catalog-types";
import { useFetch } from "../../data/FetchContext.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useLive } from "../../live/LiveContext.js";
import { publicAirports } from "../../map/public-airports.js";
import { utcStamp } from "../../ui/time.js";
import "./country-weather.css";

interface Storm {
  readonly from: number;
  readonly until: number;
  readonly vicinity: boolean;
  readonly change: string | null;
  readonly probability: number | null;
}

interface WeatherReading {
  readonly country: string;
  readonly station: string | null;
  readonly observation: {
    readonly observedAt: number;
    readonly thunderstorm: boolean;
    readonly vicinity: boolean;
  } | null;
  readonly forecast: {
    readonly issuedAt: number;
    readonly validUntil: number;
    readonly thunderstorms: readonly Storm[];
  } | null;
}

export function CountryWeather({
  zone,
  state,
}: {
  readonly zone: string;
  readonly state: StateFile | null;
}): ReactElement {
  const { t } = useLanguage();
  const { now } = useLive();
  const fetchImpl = useFetch();
  const [reading, setReading] = useState<WeatherReading | null>(null);
  const updatedAt = state?.reading.generatedAt;
  useEffect(() => {
    let active = true;
    void fetchImpl("/monitor/v1/weather/" + zone + ".json")
      .then(async (response) => {
        if (!response.ok) return;
        const weather = (await response.json()) as WeatherReading | null;
        if (active && weather?.country === zone) setReading(weather);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [fetchImpl, updatedAt, zone]);

  const weather = reading?.country === zone ? reading : null;
  const station = publicAirports(state).find((site) => site.zone === zone);
  const latest = weather?.observation;
  // METAR reporting is considered current for 90 minutes.
  const observation = latest && latest.observedAt >= now - 5400 ? latest : null;
  const forecast = weather?.forecast && weather.forecast.validUntil > now ? weather.forecast : null;
  const observedAt = latest?.observedAt ?? station?.lastReportAt;
  const storm = forecast?.thunderstorms.find(({ until }) => until > now);
  const risk = storm || observation?.thunderstorm ? "storm" : "neutral";

  return (
    <section className="country-weather" data-weather={zone} data-risk={risk}>
      <div className="country-weather-heading">
        <h3>{t("Weather near the reference airport")}</h3>
        {(weather?.station || station) && (
          <span className="mono">{weather?.station ?? station?.station}</span>
        )}
      </div>
      <dl>
        <div>
          <dt>{t("Latest observation")}</dt>
          <dd>
            {observation?.thunderstorm
              ? t(
                  observation.vicinity
                    ? "Thunderstorm reported nearby"
                    : "Thunderstorm reported at the airport",
                )
              : observedAt === undefined || observedAt < now - 5400
                ? t("No recent report")
                : t("Weather report received")}
          </dd>
          {observedAt !== undefined && <dd className="small">{utcStamp(observedAt)} · METAR</dd>}
        </div>
        <div>
          <dt>{t("Airport forecast")}</dt>
          <dd>
            {storm
              ? t(
                  storm.probability !== null || storm.change === "TEMPO"
                    ? "Possible thunderstorm"
                    : storm.vicinity
                      ? "Thunderstorm forecast nearby"
                      : "Thunderstorm forecast at the airport",
                )
              : t(forecast ? "No thunderstorm in the current forecast" : "Forecast unavailable")}
          </dd>
          {storm && (
            <dd className="small">
              {utcStamp(storm.from)} – {utcStamp(storm.until)}
              {storm.probability !== null &&
                " · " + t("{count}% probability", { count: storm.probability })}
            </dd>
          )}
          {forecast && (
            <dd className="small">
              {t("Issued {time}", { time: utcStamp(forecast.issuedAt) })} · TAF
            </dd>
          )}
        </div>
      </dl>
      <p className="small">{t("Airport-area context")} · NOAA/NWS Aviation Weather Center</p>
    </section>
  );
}
