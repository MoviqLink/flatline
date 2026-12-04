import type { CountryLookup } from "./cells.ts";
import { numeric, outdoorLocation } from "./civil-sensors.ts";
import { epoch, finite, type Entry } from "./model.ts";
import type { SensorId } from "./probe-key.ts";

const FIELD = {
  temperature: { name: "temperatureC", min: -98, max: 75 },
  humidity: { name: "humidityPct", min: 0, max: 100 },
  pressure: { name: "pressureHpa", min: 25_000, max: 115_000, divisor: 100 },
  P1: { name: "pm10UgM3", min: 0, max: 5000 },
  P2: { name: "pm25UgM3", min: 0, max: 5000 },
  noise_LAeq: { name: "noiseDbA", min: 0, max: 160 },
} as const;

type Metric = { name: string; min: number; max: number; divisor?: number };
const values = (field: string): Metric | undefined => FIELD[field as keyof typeof FIELD];

// Sensor.Community specifies UTC for timestamps without an offset.
export function sensorTime(input: unknown): number | null {
  if (typeof input !== "string") return null;
  const parts = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/.exec(
    input,
  );
  if (!parts) return null;
  const instant = `${parts[1]}T${parts[2]}`;
  const calendar = Date.parse(instant + "Z");
  if (!Number.isFinite(calendar) || new Date(calendar).toISOString().slice(0, 19) !== instant)
    return null;
  return epoch(`${instant}${parts[3] ?? ""}${parts[4] ?? "Z"}`);
}

export function sensorMetrics(measurements: readonly [string, unknown][]): Record<string, number> {
  return Object.fromEntries(
    measurements.flatMap(([field, value]) => {
      const metric = values(field);
      const number = numeric(value);
      return metric === undefined || !finite(number) || number < metric.min || number > metric.max
        ? []
        : [[metric.name, number / (metric.divisor ?? 1)]];
    }),
  );
}

export function readSensorCsv(
  csv: string,
  cutoffAt: number,
  find: CountryLookup,
  identify: SensorId,
): Entry[] {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const fields = header?.replace(/^\uFEFF/, "").split(";") ?? [];
  const columns = ["location", "timestamp", "lon", "lat"].map((field) => fields.indexOf(field));
  if (columns.includes(-1)) return [];
  return lines.flatMap((line) => {
    const row = line.split(";");
    const [site, time, longitude, latitude] = columns.map((index) => row[index]);
    const observedAt = sensorTime(time);
    if (
      typeof site !== "string" ||
      !/^\d+$/.test(site) ||
      observedAt === null ||
      observedAt > cutoffAt
    )
      return [];
    const location = outdoorLocation(
      "sensor-community",
      site,
      numeric(longitude),
      numeric(latitude),
      find,
      identify,
    );
    if (location === undefined) return [];
    const metrics = sensorMetrics(fields.map((field, index) => [field, row[index]]));
    return [{ ...location, observation: { observedAt, metrics, status: "reporting" } }];
  });
}
