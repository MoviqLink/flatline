import { epoch, finite, record, text } from "./territory-observation-input.js";
import type { Presence, TerritoryNode } from "./territory-types.js";

interface MonitorNode extends TerritoryNode {
  readonly validUntil: number;
}

export interface MonitorReading {
  readonly mode: "live" | "paused" | "replay";
  readonly generatedAt: number | null;
  readonly nodes: readonly MonitorNode[];
}

const timestamp = (at: unknown): at is number => epoch(at) && at > 0;

/** Read the same country document used by the territorial operations map. */
export function readMonitorCountry(raw: unknown, zone: string): MonitorReading {
  if (
    !record(raw) ||
    raw.countryCode !== zone ||
    (raw.mode !== "live" && raw.mode !== "paused" && raw.mode !== "replay") ||
    !record(raw.nodes) ||
    (raw.mode === "live" && !timestamp(raw.generatedAt))
  )
    throw new Error("Invalid country monitor reading");

  const nodes = Object.entries(raw.nodes).flatMap<MonitorNode>(([id, row]) => {
    if (
      !record(row) ||
      !text(row.sourceId) ||
      row.sourceId === "wspr" ||
      !text(row.family) ||
      !finite(row.latitude) ||
      !finite(row.longitude) ||
      Math.abs(row.latitude) > 90 ||
      Math.abs(row.longitude) > 180 ||
      !timestamp(row.observedAt)
    )
      return [];

    const status =
      row.state === "reporting" || row.state === "connected"
        ? "reporting"
        : row.state === "disconnected"
          ? "quiet"
          : "unknown";
    return [
      {
        id,
        family: row.family,
        sourceId: row.sourceId,
        latitude: row.latitude,
        longitude: row.longitude,
        locationPrecision:
          row.sourceId === "ripe-atlas"
            ? "published-probe"
            : row.sourceId === "awc-metar"
              ? "published-station"
              : "published-sensor",
        precisionKm: null,
        lastObservedAt: row.observedAt,
        validUntil: timestamp(row.validUntil) ? row.validUntil : 0,
        cadenceSeconds: null,
        status,
        observations: [],
      },
    ];
  });
  return {
    mode: raw.mode,
    generatedAt: timestamp(raw.generatedAt) ? raw.generatedAt : null,
    nodes,
  };
}

export function monitorPresence(reading: MonitorReading | null, now: number): readonly Presence[] {
  return (
    reading?.nodes.map((node) =>
      reading.mode === "live" && node.lastObservedAt <= now && node.validUntil > now
        ? node.status
        : "unknown",
    ) ?? []
  );
}
