import { locatorCountry } from "../country-lookup.ts";
import type { countryLookup } from "../country-lookup.ts";
import type { Entry, Location, SourceId } from "./model.ts";

export type CountryLookup = ReturnType<typeof countryLookup>;
type CellSource = Exclude<SourceId, "awc-metar">;
const HOUR = 3600;
const MIN_COHORT = 3;

export function makeLocator(value: unknown, find: CountryLookup): Location | undefined {
  if (typeof value !== "string" || !/^[A-R]{2}\d{2}$/.test(value)) return;
  const countryCode = locatorCountry(value, find);
  if (countryCode === null) return;
  return {
    id: `wspr:${value}`,
    sourceId: "wspr",
    family: "wspr",
    countryCode,
    longitude: -179 + 20 * (value.charCodeAt(0) - 65) + 2 * Number(value[2]),
    latitude: -89.5 + 10 * (value.charCodeAt(1) - 65) + Number(value[3]),
    locationPrecision: "approximate-cell",
    precisionKm: 125,
  };
}

export function quarterCell(
  sourceId: CellSource,
  longitude: number,
  latitude: number,
  find: CountryLookup,
  knownCountry?: string,
): Location | undefined {
  const x = Math.floor(longitude * 4);
  const y = Math.floor(latitude * 4);
  const center: readonly [number, number] = [(x + 0.5) / 4, (y + 0.5) / 4];
  const countryCode = find(center);
  if (countryCode === null || (knownCountry !== undefined && knownCountry !== countryCode)) return;
  if (knownCountry === undefined) {
    const corners = [
      [x, y],
      [x + 1, y],
      [x, y + 1],
      [x + 1, y + 1],
    ] as const;
    if (corners.some(([column, row]) => find([column / 4, row / 4]) !== countryCode)) return;
  }
  return {
    id: `${sourceId}:${countryCode}:${x}:${y}`,
    sourceId,
    family: sourceId,
    countryCode,
    longitude: (x + 0.5) / 4,
    latitude: (y + 0.5) / 4,
    locationPrecision: "approximate-cell",
    precisionKm: 20,
  };
}

type Sighting = {
  location: Location;
  member: string;
  observedAt: number;
  metric?: string;
  amount?: number;
};

export function summarizeCells(sightings: readonly Sighting[], countMetric?: string): Entry[] {
  const buckets = new Map<string, { location: Location; records: Sighting[] }>();
  for (const sighting of sightings) {
    const key = `${sighting.location.id}:${Math.floor(sighting.observedAt / HOUR)}`;
    const bucket = buckets.get(key) ?? { location: sighting.location, records: [] };
    bucket.records.push(sighting);
    buckets.set(key, bucket);
  }
  return [...buckets.values()].flatMap(({ location, records }) => {
    const members = new Set(records.map(({ member }) => member));
    if (members.size < MIN_COHORT) return [];
    const metrics: Record<string, number> = {};
    if (countMetric !== undefined) metrics[countMetric] = members.size;
    const counted = new Set<string>();
    let observedAt = 0;
    for (const record of records) {
      observedAt = Math.max(observedAt, record.observedAt);
      if (record.metric === undefined) continue;
      const key = `${record.member}:${record.observedAt}:${record.metric}`;
      if (counted.has(key)) continue;
      counted.add(key);
      metrics[record.metric] = (metrics[record.metric] ?? 0) + (record.amount ?? 1);
    }
    return [
      {
        ...location,
        observation: { observedAt, windowStartAt: observedAt - (observedAt % HOUR), metrics },
      },
    ];
  });
}
