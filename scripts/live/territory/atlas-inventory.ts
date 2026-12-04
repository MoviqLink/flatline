import { atlasDay } from "./atlas-probes.ts";
import { quarterCell, type CountryLookup } from "./cells.ts";
import { finite, inRange, isRow, rows, type Entry, type Location } from "./model.ts";

type Tally = { location: Location; listed: Map<number, boolean>; observedAt: number };

export function readAtlasInventory(raw: unknown, cutoffAt: number, find: CountryLookup): Entry[] {
  const daily = new Map<string, Tally>();
  const probes = isRow(raw) ? raw["objects"] : undefined;
  for (const row of rows(probes)) {
    const [id, status, day, country, lon, lat] = [
      row["id"],
      row["status_name"],
      row["day"],
      row["country_code"],
      row["longitude"],
      row["latitude"],
    ];
    if (
      row["is_public"] !== true ||
      !finite(id) ||
      typeof country !== "string" ||
      !inRange(lon, 180) ||
      !inRange(lat, 90) ||
      (status !== "Connected" && status !== "Disconnected")
    )
      continue;
    const observedAt = atlasDay(day);
    if (observedAt === null || observedAt > cutoffAt) continue;
    const location = quarterCell("ripe-atlas", lon, lat, find, country);
    if (location === undefined) continue;
    const key = `${location.id}:${observedAt}`;
    const tally = daily.get(key) ?? { location, listed: new Map<number, boolean>(), observedAt };
    tally.listed.set(id, status === "Connected");
    daily.set(key, tally);
  }
  return [...daily.values()].flatMap(({ location, listed, observedAt }) => {
    if (listed.size < 3) return [];
    const connected = [...listed.values()].filter(Boolean).length;
    const disconnected = listed.size - connected;
    return [
      {
        ...location,
        observation: {
          observedAt,
          timePrecision: "day",
          metrics: {
            listedProbes: listed.size,
            ...((connected > 0 && connected < 3) || (disconnected > 0 && disconnected < 3)
              ? {}
              : {
                  listedConnectedProbes: connected,
                  listedDisconnectedProbes: disconnected,
                }),
          },
        },
      },
    ];
  });
}
