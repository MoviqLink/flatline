import type { CountryLookup } from "./cells.ts";
import { epoch, inRange, isRow, rows, type Entry, type Location } from "./model.ts";
import type { SensorId } from "./probe-key.ts";

export type SensorSource = "opensensemap" | "sensor-community";
export const numeric = (value: unknown) =>
  typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim()) ? Number(value) : value;

export function outdoorLocation(
  sourceId: SensorSource,
  id: string,
  longitude: unknown,
  latitude: unknown,
  find: CountryLookup,
  identify: SensorId,
  country?: string,
): Location | undefined {
  if (!inRange(longitude, 180) || !inRange(latitude, 90)) return;
  const lon = Number(longitude.toFixed(1));
  const lat = Number(latitude.toFixed(1));
  const countryCode = find([lon, lat]);
  if (countryCode === null || (country !== undefined && countryCode !== country)) return;
  return {
    id: identify(sourceId, id),
    family: sourceId,
    sourceId,
    countryCode,
    latitude: lat,
    longitude: lon,
    locationPrecision: "published-sensor",
    precisionKm: null,
    coordinateStepDegrees: 0.1,
  };
}

export function readBoxPoints(
  raw: unknown,
  cutoffAt: number,
  find: CountryLookup,
  identify: SensorId,
  capturedAt?: number,
): Entry[] {
  const boxes = rows(raw);
  const latest = boxes.reduce((last, row) => {
    const stamp = epoch(row["lastMeasurementAt"]);
    return stamp !== null && stamp <= cutoffAt ? Math.max(last, stamp) : last;
  }, 0);
  return boxes.flatMap((row) => {
    const [id, point, stamp] = [row["_id"], row["currentLocation"], row["lastMeasurementAt"]];
    const observedAt = epoch(stamp);
    if (
      row["exposure"] !== "outdoor" ||
      typeof id !== "string" ||
      observedAt === null ||
      observedAt > cutoffAt ||
      observedAt < latest - 24 * 3600 ||
      (capturedAt !== undefined && observedAt > capturedAt)
    )
      return [];
    const xy = isRow(point) ? point["coordinates"] : undefined;
    if (!Array.isArray(xy)) return [];
    const [longitude, latitude] = xy as unknown[];
    const location = outdoorLocation("opensensemap", id, longitude, latitude, find, identify);
    return location === undefined
      ? []
      : [
          {
            ...location,
            observation: {
              observedAt,
              metrics: {},
              status: "reporting",
              ...(capturedAt === undefined ? {} : { capturedAt }),
            },
          },
        ];
  });
}
