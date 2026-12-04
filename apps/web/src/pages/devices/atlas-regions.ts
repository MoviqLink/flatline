import type { AtlasCollection } from "./atlas-collection.js";
import type { GeoJSONSource, Map as LibreMap } from "maplibre-gl";
import { TOKENS as C } from "../../styles/tokens.js";
import type { Region } from "./country-regions.js";

const empty: AtlasCollection = { type: "FeatureCollection", features: [] };
export function addRegions(map: LibreMap, zone: string, language: string) {
  map.addSource("atlas-regions", { type: "geojson", data: empty });
  map.addLayer(
    {
      id: "atlas-region-ground",
      type: "fill",
      source: "atlas-regions",
      paint: { "fill-color": C["--atlas-land"] },
    },
    "atlas-streets",
  );
  map.addLayer({
    id: "atlas-region-border",
    type: "line",
    source: "atlas-regions",
    paint: {
      "line-color": C["--stale"],
      "line-width": 0.8,
      "line-opacity": 0.56,
    },
  });
  map.addSource("atlas-places", { type: "geojson", data: empty });
  for (const [rank, zoom] of [
    [1, 3],
    [2, 5],
    [3, 7],
  ] as const) {
    map.addLayer({
      id: "atlas-place-" + rank,
      type: "symbol",
      source: "atlas-places",
      minzoom: zoom,
      filter: ["==", ["get", "rank"], rank],
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["sans-serif"],
        "text-size": rank === 1 ? 14 : 12,
        "text-padding": 5,
      },
      paint: { "text-color": C["--panel"], "text-halo-color": C["--ink"], "text-halo-width": 1.5 },
    });
  }
  type Place = {
    name: string;
    names?: Record<string, string>;
    lon: number;
    lat: number;
    rank: number;
  };
  const source = map.getSource<GeoJSONSource>("atlas-places");
  void fetch("/basemap/" + zone + ".json")
    .then((r) => (r.ok ? r.json() : null))
    .then((file) => {
      if (!source || map.getSource("atlas-places") !== source || !Array.isArray(file?.places))
        return;
      source.setData({
        type: "FeatureCollection",
        features: file.places.map((p: Place) => ({
          type: "Feature",
          properties: {
            name: p.names?.[language] ?? p.name,
            rank: p.rank,
          },
          geometry: { type: "Point", coordinates: [p.lon, p.lat] },
        })),
      });
    })
    .catch(() => undefined);
}
export function regionData(regions: readonly Region[]) {
  return {
    type: "FeatureCollection",
    features: regions.map((region) => ({
      type: "Feature",
      geometry: region.geometry,
      properties: {},
    })),
  } as unknown as AtlasCollection;
}
