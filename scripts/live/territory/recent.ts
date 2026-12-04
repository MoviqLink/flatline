import { AIRPORTS } from "../device-coverage-info.ts";
import { makeLocator, quarterCell, summarizeCells, type CountryLookup } from "./cells.ts";
import { epoch, finite, inRange, isRow, rows, type Entry } from "./model.ts";

const stationCountries = new Map(
  Object.entries(AIRPORTS).map(([country, station]) => [station, country]),
);
const weatherFields = {
  temp: "temperatureC",
  dewp: "dewPointC",
  wspd: "windSpeedKt",
  altim: "pressureHpa",
  wdir: "windDirectionDeg",
} as const;

export function readMetar(raw: unknown, cutoffAt: number): Entry[] {
  return rows(raw).flatMap((data) => {
    const id = data["icaoId"];
    const observedAt = epoch(data["obsTime"]);
    const latitude = data["lat"];
    const longitude = data["lon"];
    if (
      typeof id !== "string" ||
      observedAt === null ||
      observedAt > cutoffAt ||
      !inRange(latitude, 90) ||
      !inRange(longitude, 180)
    )
      return [];
    const countryCode = stationCountries.get(id);
    if (countryCode === undefined) return [];
    const name = data["name"];
    const metrics = Object.fromEntries(
      Object.entries(weatherFields).flatMap(([field, metric]) => {
        const value = data[field];
        return finite(value) ? [[metric, value]] : [];
      }),
    );
    return [
      {
        id,
        label: typeof name === "string" ? name : id,
        countryCode,
        family: "metar",
        sourceId: "awc-metar",
        latitude,
        longitude,
        precisionKm: null,
        locationPrecision: "published-station",
        observation: { observedAt, metrics, status: "reporting" },
      },
    ];
  });
}

export function readBoxes(raw: unknown, cutoffAt: number, find: CountryLookup): Entry[] {
  const last = new Map<string, { row: Record<string, unknown>; observedAt: number }>();
  for (const row of rows(raw)) {
    const key = row["_id"];
    const observedAt = epoch(row["lastMeasurementAt"]);
    if (
      typeof key !== "string" ||
      row["exposure"] !== "outdoor" ||
      observedAt === null ||
      observedAt > cutoffAt
    )
      continue;
    if (observedAt > (last.get(key)?.observedAt ?? 0)) last.set(key, { row, observedAt });
  }
  const newest = [...last.values()].reduce((max, { observedAt }) => Math.max(max, observedAt), 0);
  const sightings = [...last.entries()].flatMap(([member, { row, observedAt }]) => {
    if (observedAt < newest - 24 * 3600) return [];
    const geo = row["currentLocation"];
    const xy: unknown = isRow(geo) ? geo["coordinates"] : undefined;
    if (!Array.isArray(xy)) return [];
    const [lon, lat] = xy as unknown[];
    if (!inRange(lon, 180) || !inRange(lat, 90)) return [];
    const location = quarterCell("opensensemap", lon, lat, find);
    return location === undefined ? [] : [{ location, member, observedAt }];
  });
  return summarizeCells(sightings, "observedDevices");
}

export function readWsprLocators(raw: unknown, cutoffAt: number, find: CountryLookup): Entry[] {
  const data = isRow(raw) ? raw["data"] : undefined;
  const meta = isRow(raw) ? raw["meta"] : undefined;
  if (!Array.isArray(data) || !Array.isArray(meta)) return [];
  const names = (meta as unknown[]).map((field) => (isRow(field) ? field["name"] : null));
  const indices = ["locator", "reported", "newest"].map((name) => names.indexOf(name));
  if (indices.includes(-1)) return [];
  return (data as unknown[]).flatMap((row) => {
    if (!Array.isArray(row)) return [];
    const [locator, reported, stamp] = indices.map((index) => (row as unknown[])[index]);
    const count =
      typeof reported === "string" && /^\d+$/.test(reported) ? Number(reported) : reported;
    const observedAt = epoch(
      typeof stamp === "string" && /^\d+$/.test(stamp) ? Number(stamp) : stamp,
    );
    if (
      !finite(count) ||
      !Number.isSafeInteger(count) ||
      count < 3 ||
      observedAt === null ||
      observedAt > cutoffAt
    )
      return [];
    const location = makeLocator(locator, find);
    return location === undefined
      ? []
      : [
          {
            ...location,
            observation: { observedAt, metrics: { observedReceivers: count } },
          },
        ];
  });
}
