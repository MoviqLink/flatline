import { quarterCell, summarizeCells, type CountryLookup } from "./cells.ts";
import { finite, inRange, isRow, rows, type Entry, type Row } from "./model.ts";
import { numeric, outdoorLocation } from "./civil-sensors.ts";
import { sensorMetrics, sensorTime } from "./sensor-csv.ts";
import type { SensorId } from "./probe-key.ts";

export function readSensorSnapshot(
  body: unknown,
  cutoffAt: number,
  find: CountryLookup,
  identify: SensorId,
): Entry[] {
  const items = rows(body).flatMap((record) => {
    const site = record["location"];
    if (!isRow(site)) return [];
    const indoor = site["indoor"];
    if (indoor !== 0 && indoor !== false && indoor !== "0") return [];
    const [country, siteId, timestamp] = [site["country"], site["id"], record["timestamp"]];
    const lon = numeric(site["longitude"]);
    const lat = numeric(site["latitude"]);
    const observedAt = sensorTime(timestamp);
    if (
      typeof country !== "string" ||
      !finite(siteId) ||
      !inRange(lon, 180) ||
      !inRange(lat, 90) ||
      observedAt === null ||
      observedAt > cutoffAt ||
      observedAt < cutoffAt - 24 * 3600
    )
      return [];
    const measurements: [string, unknown][] = rows(record["sensordatavalues"]).flatMap((metric) => {
      const field = metric["value_type"];
      return typeof field === "string" ? [[field, metric["value"]]] : [];
    });
    return [
      {
        country,
        member: String(siteId),
        lon,
        lat,
        observedAt,
        metrics: sensorMetrics(measurements),
      },
    ];
  });
  const points: Entry[] = items.flatMap(({ country, member, lon, lat, observedAt, metrics }) => {
    const location = outdoorLocation("sensor-community", member, lon, lat, find, identify, country);
    return location === undefined
      ? []
      : [{ ...location, observation: { observedAt, metrics, status: "reporting" } }];
  });
  const cells = summarizeCells(
    items.flatMap(({ country, member, lon, lat, observedAt }) => {
      const location = quarterCell("sensor-community", lon, lat, find, country);
      return location === undefined ? [] : [{ location, member, observedAt }];
    }),
    "observedDevices",
  );
  return [...points, ...cells];
}

export function publicAtlasRows(body: unknown): Row[] {
  return rows(isRow(body) ? body["results"] : undefined).flatMap((record) => {
    const point = record["geometry"];
    const id = record["id"];
    const country = record["country_code"];
    const coordinates =
      isRow(point) && point["type"] === "Point" ? point["coordinates"] : undefined;
    if (
      record["is_public"] !== true ||
      !Array.isArray(coordinates) ||
      !finite(id) ||
      typeof country !== "string"
    )
      return [];
    const [longitude, latitude] = coordinates as unknown[];
    return inRange(longitude, 180) && inRange(latitude, 90)
      ? [{ id, country_code: country, longitude, latitude, is_public: true }]
      : [];
  });
}
