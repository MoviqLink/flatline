import type { StateFile } from "@flatline/catalog-types";
import { useEffect } from "react";
import type { MapLike } from "./map-types.js";
import { TOKENS } from "../styles/tokens.js";

export interface PublicAirport {
  readonly station: string;
  readonly zone: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly lastReportAt: number;
}

export const AIRPORTS_SOURCE = "reference-airports";

export function publicAirports(state: StateFile | null): PublicAirport[] {
  const aviation = state?.devices["awc-metar"];
  const sites = (aviation as { readonly publicSites?: unknown } | undefined)?.publicSites;
  if (!Array.isArray(sites) || state === null) return [];
  return sites.flatMap((v: unknown) => {
    const s = v as Partial<PublicAirport> | null;
    return s != null &&
      typeof s.station === "string" &&
      /^[A-Z0-9]{4}$/.test(s.station) &&
      typeof s.zone === "string" &&
      Object.hasOwn(state.zones, s.zone) &&
      typeof s.latitude === "number" &&
      Math.abs(s.latitude) <= 90 &&
      typeof s.longitude === "number" &&
      Math.abs(s.longitude) <= 180 &&
      typeof s.lastReportAt === "number" &&
      Number.isInteger(s.lastReportAt) &&
      s.lastReportAt >= 0 &&
      s.lastReportAt <= Date.parse(state.reading.generatedAt) / 1000
      ? [s as PublicAirport]
      : [];
  });
}

const collection = (sites: readonly PublicAirport[] = []) => ({
  type: "FeatureCollection",
  features: sites.map((s) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [s.longitude, s.latitude] },
    properties: { station: s.station },
  })),
});

export const airportsSource = { type: "geojson", data: collection() };
export const airportsLayer = {
  id: AIRPORTS_SOURCE,
  type: "circle",
  source: AIRPORTS_SOURCE,
  paint: {
    "circle-color": TOKENS["--card"],
    "circle-radius": 4,
    "circle-stroke-width": 2,
    "circle-stroke-color": TOKENS["--signal"],
  },
};

export function useAirportSites(
  map: MapLike | null,
  ready: boolean,
  sites: readonly PublicAirport[] | undefined,
): void {
  useEffect(() => {
    if (map !== null && ready) map.getSource(AIRPORTS_SOURCE)?.setData(collection(sites));
  }, [map, ready, sites]);
}
