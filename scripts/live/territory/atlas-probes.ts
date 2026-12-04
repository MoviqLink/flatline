import {
  epoch,
  finite,
  inRange,
  isRow,
  rows,
  type Entry,
  type Location,
  type Row,
} from "./model.ts";
import type { ProbeId } from "./probe-key.ts";

const DEGREE_STEP = 0.01;
const display = (coordinate: number) => Number(coordinate.toFixed(2));

function publicPoint(
  row: Row,
  identify: ProbeId,
  countries: ReadonlySet<string>,
): Location | undefined {
  const [id, country, longitude, latitude] = [
    row["id"],
    row["country_code"],
    row["longitude"],
    row["latitude"],
  ];
  if (
    row["is_public"] !== true ||
    !finite(id) ||
    typeof country !== "string" ||
    !countries.has(country) ||
    !inRange(longitude, 180) ||
    !inRange(latitude, 90)
  )
    return;
  return {
    id: identify(id),
    countryCode: country,
    family: "ripe-atlas-probe",
    sourceId: "ripe-atlas",
    longitude: display(longitude),
    latitude: display(latitude),
    locationPrecision: "published-probe",
    precisionKm: null,
    coordinateStepDegrees: DEGREE_STEP,
  };
}

export function atlasDay(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{8}$/.test(value)) return null;
  const marked = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T00:00:00Z`;
  const time = epoch(marked);
  return time !== null && new Date(time * 1000).toISOString().slice(0, 10) === marked.slice(0, 10)
    ? time
    : null;
}

export function readDailyProbes(
  raw: unknown,
  cutoffAt: number,
  countries: ReadonlySet<string>,
  identify: ProbeId,
): Entry[] {
  return rows(isRow(raw) ? raw["objects"] : undefined).flatMap((record) => {
    const state = record["status_name"];
    const observedAt = atlasDay(record["day"]);
    if (
      observedAt === null ||
      observedAt > cutoffAt ||
      (state !== "Connected" && state !== "Disconnected")
    )
      return [];
    const location = publicPoint(record, identify, countries);
    return location === undefined
      ? []
      : [
          {
            ...location,
            observation: {
              observedAt,
              timePrecision: "day",
              metrics: { inventoryConnected: Number(state === "Connected") },
            },
          },
        ];
  });
}

export function readPublicProbeEvents(
  probes: readonly Row[],
  events: readonly Row[],
  cutoffAt: number,
  countries: ReadonlySet<string>,
  identify: ProbeId,
): Entry[] {
  const locations = new Map(
    probes.flatMap((record) => {
      const location = publicPoint(record, identify, countries);
      return location === undefined ? [] : [[record["id"], location] as const];
    }),
  );
  return events.flatMap((event) => {
    const location = locations.get(event["prb_id"]);
    const observedAt = epoch(event["timestamp"]);
    const state = event["event"];
    if (
      location === undefined ||
      observedAt === null ||
      observedAt > cutoffAt ||
      (state !== "connect" && state !== "disconnect")
    )
      return [];
    return [
      {
        ...location,
        observation: {
          observedAt,
          metrics: { atlasConnected: Number(state === "connect") },
          status: state === "connect" ? "reporting" : "quiet",
        },
      },
    ];
  });
}
