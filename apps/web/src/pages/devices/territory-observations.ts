import type { PublicAirport } from "../../map/public-airports.js";
import type { TerritoryNode } from "./territory-types.js";

export const measures: Readonly<Record<string, string>> = {
  temperatureC: "Air temperature: {value} °C",
  humidityPct: "Humidity: {value}%",
  pm25UgM3: "PM2.5: {value} µg/m³",
  pm10UgM3: "PM10: {value} µg/m³",
  noiseDbA: "Noise (LAeq): {value} dB(A)",
  dewPointC: "Dew point: {value} °C",
  windSpeedKt: "Wind: {value} kt",
  windDirectionDeg: "Wind direction: {value}°",
  pressureHpa: "Air pressure: {value} hPa",
  observedDevices: "Devices observed: {value}",
  connectionEvents: "Connection events: {value}",
  disconnectionEvents: "Disconnection events: {value}",
  observedReceivers: "Receivers observed: {value}",
  spotCount: "Reception reports: {value}",
  listedProbes: "Probes listed: {value}",
  listedConnectedProbes: "Listed as connected: {value}",
  listedDisconnectedProbes: "Listed as disconnected: {value}",
};
export function archiveTimes(nodes: readonly TerritoryNode[]): number[] {
  return [
    ...new Set(
      nodes.flatMap((node) =>
        node.statusObservedAt === undefined
          ? node.observations.map((item) => item.observedAt)
          : [node.statusObservedAt, ...node.observations.map((item) => item.observedAt)],
      ),
    ),
  ].sort((a, b) => a - b);
}

export function defaultArchiveTime(node: TerritoryNode | undefined, times: readonly number[]) {
  return (
    [...(node?.observations ?? [])]
      .reverse()
      .find(
        (sample) =>
          sample.timePrecision === "day" && sample.metrics["inventoryConnected"] !== undefined,
      )?.observedAt ??
    times.at(-1) ??
    null
  );
}

export function exactObservationTime(node: TerritoryNode | undefined, at: number | null) {
  return node?.observations.some(
    (sample) => sample.observedAt === at && sample.timePrecision !== "day",
  ) ||
    (node && node.statusObservedAt === at && node.status !== "unknown")
    ? at
    : null;
}

export function stationOf(site: PublicAirport): TerritoryNode {
  return {
    id: site.station,
    family: "metar",
    sourceId: "awc-metar",
    latitude: site.latitude,
    longitude: site.longitude,
    locationPrecision: "published-station",
    precisionKm: null,
    lastObservedAt: site.lastReportAt,
    status: "unknown",
    cadenceSeconds: null,
    observations: [{ observedAt: site.lastReportAt, status: "reporting", metrics: {} }],
  };
}
