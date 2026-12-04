import { epoch, finite, inRange, rows, type Entry } from "./model.ts";

const METRICS = {
  temp_c: "temperatureC",
  dewpoint_c: "dewPointC",
  wind_dir_degrees: "windDirectionDeg",
  wind_speed_kt: "windSpeedKt",
  wind_gust_kt: "windGustKt",
  sea_level_pressure_mb: "seaLevelPressureHpa",
  elevation_m: "elevationM",
} as const;

export const METAR_FLAGS = {
  corrected: "corrected",
  auto: "automaticReport",
  auto_station: "automaticStation",
  maintenance_indicator_on: "maintenance",
  no_signal: "providerNoSignalFlag",
  lightning_sensor_off: "lightningSensorOff",
  freezing_rain_sensor_off: "freezingRainSensorOff",
  present_weather_sensor_off: "presentWeatherSensorOff",
} as const;

type ReportType = "METAR" | "SPECI";
type Flag = (typeof METAR_FLAGS)[keyof typeof METAR_FLAGS];
type BulkEntry = Entry & {
  observation: Entry["observation"] & {
    weather: { type: ReportType; flags: Flag[]; presentWeather?: string };
  };
};

// AWC publishes one METAR per line. Quoted cells may contain commas and doubled quotes.
function cells(line: string): string[] {
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((match) =>
    match[1] === undefined ? (match[2] ?? "") : match[1].replaceAll('""', '"'),
  );
}

function number(value: string | undefined): number | undefined {
  return value !== undefined && /^[+-]?\d+(?:\.\d+)?$/.test(value) ? Number(value) : undefined;
}

function stationMap(catalog: unknown, zones: readonly string[]) {
  const allowed = new Set(zones);
  return new Map(
    rows(catalog).flatMap(({ icaoId, country, site, lat, lon }) => {
      if (
        typeof icaoId !== "string" ||
        typeof country !== "string" ||
        !allowed.has(country) ||
        !inRange(lat, 90) ||
        !inRange(lon, 180)
      )
        return [];
      return [[icaoId, { country, site, lat, lon }] as const];
    }),
  );
}

function numericMeasurements(value: (field: string) => string | undefined): Record<string, number> {
  const measurements: Record<string, number> = Object.fromEntries(
    Object.entries(METRICS).flatMap(([field, metric]) => {
      const measure = number(value(field));
      return finite(measure) ? [[metric, measure]] : [];
    }),
  );
  const altimeter = number(value("altim_in_hg"));
  if (finite(altimeter)) {
    measurements["altimeterInHg"] = altimeter;
    measurements["pressureHpa"] = Math.round(altimeter * 338.638867) / 10;
  }
  const visibility = value("visibility_statute_mi");
  if (visibility !== undefined) {
    const lowerBound = visibility.endsWith("+");
    const distance = number(visibility.replace(/\+$/, ""));
    if (finite(distance)) {
      measurements[lowerBound ? "visibilityAtLeastStatuteMi" : "visibilityStatuteMi"] = distance;
    }
  }
  return measurements;
}

/** Join official UTC observations to the official ICAO station catalogue. */
export function readMetarBulk(
  raw: string,
  catalog: unknown,
  cutoffAt: number,
  zones: readonly string[],
): BulkEntry[] {
  const stations = stationMap(catalog, zones);
  if (stations.size === 0) throw new Error("The AWC station catalogue has no watched stations.");
  const input = raw.replace(/^\uFEFF/, "").split(/\r?\n/);
  const start = input.findIndex((line) => /^(?:"raw_text"|raw_text),/.test(line));
  const columns = start < 0 ? [] : cells(input[start] ?? "");
  const required = ["station_id", "observation_time", "latitude", "longitude", "metar_type"];
  if (!required.every((name) => columns.includes(name)))
    throw new Error("Invalid AWC METAR CSV header.");
  const indices = new Map(columns.map((field, index) => [field, index]));
  return input.slice(start + 1).flatMap((line) => {
    if (line.length === 0) return [];
    const fields = cells(line);
    if (fields.length !== columns.length) return [];
    const value = (field: string) => fields[indices.get(field) ?? -1];
    const id = value("station_id");
    const station = id === undefined ? undefined : stations.get(id);
    const observed = value("observation_time");
    const observedAt = observed?.endsWith("Z") ? epoch(observed) : null;
    const type = value("metar_type");
    if (
      id === undefined ||
      station === undefined ||
      observedAt === null ||
      observedAt > cutoffAt ||
      (type !== "METAR" && type !== "SPECI")
    )
      return [];
    const lat = number(value("latitude"));
    const lon = number(value("longitude"));
    const hasCoordinates = inRange(lat, 90) && inRange(lon, 180);
    const presentWeather = value("wx_string");
    const flags = Object.entries(METAR_FLAGS).flatMap(([field, flag]) =>
      value(field) === "TRUE" ? [flag] : [],
    );
    return [
      {
        id,
        label: typeof station.site === "string" && station.site.trim() !== "" ? station.site : id,
        countryCode: station.country,
        family: "metar",
        sourceId: "awc-metar",
        latitude: hasCoordinates ? lat : station.lat,
        longitude: hasCoordinates ? lon : station.lon,
        locationPrecision: "published-station",
        precisionKm: null,
        observation: {
          observedAt,
          metrics: numericMeasurements(value),
          status: "reporting",
          weather: { type, flags, ...(presentWeather === undefined ? {} : { presentWeather }) },
        },
      },
    ];
  });
}
