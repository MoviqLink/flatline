import { makeLocator, quarterCell, summarizeCells, type CountryLookup } from "./cells.ts";
import { epoch, finite, inRange, isRow, rows, type Entry, type Row } from "./model.ts";

export function readAtlas(
  inventory: unknown,
  reports: unknown,
  cutoffAt: number,
  find: CountryLookup,
): Entry[] {
  const members = new Map(
    rows(isRow(inventory) ? inventory["objects"] : undefined).flatMap((data) => {
      const [id, country, lon, lat] = [
        data["id"],
        data["country_code"],
        data["longitude"],
        data["latitude"],
      ];
      if (
        data["is_public"] === false ||
        !finite(id) ||
        typeof country !== "string" ||
        !inRange(lon, 180) ||
        !inRange(lat, 90)
      )
        return [];
      const location = quarterCell("ripe-atlas", lon, lat, find, country);
      return location === undefined ? [] : [[id, location] as const];
    }),
  );
  return summarizeCells(
    rows(reports).flatMap((row) => {
      const id = row["prb_id"];
      const observedAt = epoch(row["timestamp"]);
      const event = row["event"];
      if (
        !finite(id) ||
        observedAt === null ||
        observedAt > cutoffAt ||
        (event !== "connect" && event !== "disconnect")
      )
        return [];
      const location = members.get(id);
      return location === undefined
        ? []
        : [
            {
              location,
              member: String(id),
              observedAt,
              metric: event === "connect" ? "connectionEvents" : "disconnectionEvents",
            },
          ];
    }),
  );
}

export function readSensorCommunity(
  inventory: unknown,
  reports: unknown,
  cutoffAt: number,
  find: CountryLookup,
): Entry[] {
  const members = new Map(
    rows(inventory).flatMap((row) => {
      const [sensor, member, lon, lat, country] = [
        row["sensor_id"],
        row["location"],
        row["lon"],
        row["lat"],
        row["country"],
      ];
      if (
        !finite(sensor) ||
        (typeof member !== "string" && !finite(member)) ||
        !inRange(lon, 180) ||
        !inRange(lat, 90) ||
        typeof country !== "string"
      )
        return [];
      const location = quarterCell("sensor-community", lon, lat, find, country);
      return location === undefined
        ? []
        : [[sensor, { member: String(member), location }] as const];
    }),
  );
  return summarizeCells(
    rows(reports).flatMap((row) => {
      const id = row["sensor_id"];
      const observedAt = epoch(row["timestamp"]);
      if (!finite(id) || observedAt === null || observedAt > cutoffAt) return [];
      const found = members.get(id);
      return found === undefined ? [] : [{ ...found, observedAt }];
    }),
    "observedDevices",
  );
}

export function readWsprArchive(
  inventory: unknown,
  reports: unknown,
  cutoffAt: number,
  find: CountryLookup,
): Entry[] {
  const members = new Map(
    rows(inventory).flatMap((row: Row) => {
      const id = row["rx"];
      if (typeof id !== "string") return [];
      const location = makeLocator(row["loc"], find);
      return location === undefined ? [] : [[id, location] as const];
    }),
  );
  return summarizeCells(
    rows(reports).flatMap((row) => {
      const member = row["rx"];
      const observedAt = epoch(row["timestamp"]);
      const amount = row["spots"];
      if (
        typeof member !== "string" ||
        observedAt === null ||
        observedAt > cutoffAt ||
        !finite(amount) ||
        !Number.isSafeInteger(amount) ||
        amount <= 0
      )
        return [];
      const location = members.get(member);
      return location === undefined
        ? []
        : [
            {
              location,
              member,
              observedAt,
              metric: "spotCount",
              amount,
            },
          ];
    }),
    "observedReceivers",
  );
}
