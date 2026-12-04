import { readDailyProbes } from "./atlas-probes.ts";
import { epoch, finite, isRow, rows, type Entry, type Observation } from "./model.ts";
import type { ProbeId } from "./probe-key.ts";

export type AtlasEvent = {
  id: string;
  observedAt: number;
  event: "connect" | "disconnect";
};

export function atlasPositions(
  inventory: unknown,
  cutoffAt: number,
  countries: ReadonlySet<string>,
  identify: ProbeId,
) {
  const probes = readDailyProbes(inventory, cutoffAt, countries, identify);
  return new Map(probes.map((probe) => [probe.id, probe]));
}

export function redactAtlas(
  response: unknown,
  probes: ReadonlyMap<string, Entry>,
  startAt: number,
  endAt: number,
  identify: ProbeId,
) {
  if (!Array.isArray(response)) throw new Error("Expected a list of Atlas 7000 events.");
  const editionDates = new Set(
    [...probes.values()].map(({ observation }) => observation.observedAt),
  );
  if (editionDates.size !== 1) throw new Error("Expected a single dated probe catalogue.");
  const keep = new Map<string, AtlasEvent>();
  let publishedEvents = 0;
  let firstPublishedAt: number | null = null;
  let lastPublishedAt: number | null = null;
  for (const row of rows(response)) {
    const [probe, stamp, type] = [row["prb_id"], row["timestamp"], row["event"]];
    const observedAt = epoch(stamp);
    if (
      !finite(probe) ||
      !Number.isSafeInteger(probe) ||
      observedAt === null ||
      observedAt < startAt ||
      observedAt > endAt ||
      (row["msm_id"] !== undefined && row["msm_id"] !== 7000) ||
      (type !== "connect" && type !== "disconnect")
    )
      continue;
    publishedEvents++;
    firstPublishedAt =
      firstPublishedAt === null ? observedAt : Math.min(firstPublishedAt, observedAt);
    lastPublishedAt = lastPublishedAt === null ? observedAt : Math.max(lastPublishedAt, observedAt);
    const id = identify(probe);
    if (probes.has(id)) keep.set(`${id}:${observedAt}:${type}`, { id, observedAt, event: type });
  }
  const events = [...keep.values()].sort(
    (a, b) =>
      a.observedAt - b.observedAt || a.id.localeCompare(b.id) || a.event.localeCompare(b.event),
  );
  return {
    schemaVersion: 1,
    sourceId: "ripe-atlas",
    measurement: 7000,
    startAt,
    endAt,
    probeInventoryAt: [...editionDates][0],
    publishedEvents,
    firstPublishedAt,
    lastPublishedAt,
    events,
  };
}

export function readRedactedAtlas(
  raw: unknown,
  probes: ReadonlyMap<string, Entry>,
  cutoffAt: number,
): Entry[] {
  if (
    !isRow(raw) ||
    raw["schemaVersion"] !== 1 ||
    raw["sourceId"] !== "ripe-atlas" ||
    raw["measurement"] !== 7000
  )
    throw new Error("Expected a local pseudonymized Atlas 7000 archive.");
  const start = epoch(raw["startAt"]);
  const end = epoch(raw["endAt"]);
  if (start === null || end === null || start >= end || end > cutoffAt)
    throw new Error("Invalid Atlas event window.");
  const inventoryAt = epoch(raw["probeInventoryAt"]) ?? start - (start % 86400);
  if (![...probes.values()].some(({ observation }) => observation.observedAt === inventoryAt))
    throw new Error("The dated probe catalogue does not match this archive.");
  const collect = new Map<
    string,
    { location: Entry; observedAt: number; connected: boolean; disconnected: boolean }
  >();
  for (const row of rows(raw["events"])) {
    const [id, stamp, event] = [row["id"], row["observedAt"], row["event"]];
    const observedAt = epoch(stamp);
    const location =
      typeof id === "string" && /^atlas:[\da-f]{24}$/.test(id) ? probes.get(id) : undefined;
    if (
      location?.observation.observedAt !== inventoryAt ||
      observedAt === null ||
      observedAt < start ||
      observedAt > end ||
      observedAt > cutoffAt ||
      (event !== "connect" && event !== "disconnect")
    )
      continue;
    const key = `${location.id}:${observedAt}`;
    const pair = collect.get(key) ?? {
      location,
      observedAt,
      connected: false,
      disconnected: false,
    };
    if (event === "connect") pair.connected = true;
    else pair.disconnected = true;
    collect.set(key, pair);
  }
  return [...collect.values()].map(({ location, observedAt, connected, disconnected }) => {
    const observation: Observation =
      connected && disconnected
        ? { observedAt, metrics: { connectionEvents: 1, disconnectionEvents: 1 } }
        : {
            observedAt,
            status: connected ? "reporting" : "quiet",
            metrics: { atlasConnected: Number(connected) },
          };
    return {
      ...location,
      observation: {
        ...observation,
        position: { latitude: location.latitude, longitude: location.longitude },
        archiveWindow: { startAt: start, endAt: end },
      },
    };
  });
}
