import type { StyleSpecification } from "maplibre-gl";
import { TOKENS } from "../../styles/tokens.js";
import { registerAtlasStreets, STREET_BOUNDS, STREET_URL, STREET_ZOOM } from "./atlas-streets.js";

export const ATLAS_WATER = "atlas-water";
export const ATLAS_COUNTRIES = "atlas-countries";
export const ATLAS_LAND = "atlas-land";
export const ATLAS_BORDERS = "atlas-borders";
export const ATLAS_STREETS = "atlas-streets";
export const ATLAS_STREET_LABELS = "atlas-street-labels";
const STREET_TILES = "atlas-local-streets";

/** Shared offline country and globe map with an optional-by-zoom Barcelona street layer. */
export function atlasStyle(): StyleSpecification {
  registerAtlasStreets();
  return {
    name: "Flatline Atlas",
    version: 8,
    sources: {
      [ATLAS_COUNTRIES]: {
        type: "geojson",
        data: "/countries.geo.json",
        promoteId: "iso2",
      },
      [STREET_TILES]: {
        type: "vector",
        tiles: [STREET_URL],
        bounds: STREET_BOUNDS,
        minzoom: STREET_ZOOM,
        maxzoom: STREET_ZOOM,
        attribution: '&copy; <a href="/sources#basemap-credits">OpenStreetMap contributors</a>',
      },
    },
    layers: [
      {
        id: ATLAS_WATER,
        type: "background",
        paint: { "background-color": TOKENS["--atlas-water"] },
      },
      {
        id: ATLAS_LAND,
        type: "fill",
        source: ATLAS_COUNTRIES,
        paint: { "fill-color": TOKENS["--atlas-land"] },
      },
      {
        id: ATLAS_BORDERS,
        type: "line",
        source: ATLAS_COUNTRIES,
        paint: {
          "line-width": ["interpolate", ["linear"], ["zoom"], 0, 0.4, 6, 0.8, 11, 1.1],
          "line-color": TOKENS["--atlas-border"],
          "line-opacity": 0.8,
        },
      },
      {
        id: ATLAS_STREETS,
        type: "line",
        source: STREET_TILES,
        "source-layer": "streets",
        minzoom: STREET_ZOOM,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": TOKENS["--atlas-road"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 14, 0.65, 16, 1.35, 18, 2.5],
        },
      },
      {
        id: ATLAS_STREET_LABELS,
        type: "symbol",
        source: STREET_TILES,
        "source-layer": "streets",
        minzoom: 15,
        layout: {
          "symbol-placement": "line",
          "symbol-spacing": 180,
          "text-field": ["get", "name"],
          "text-font": ["sans-serif"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 15, 11, 18, 15],
          "text-max-angle": 35,
        },
        paint: {
          "text-color": TOKENS["--atlas-road-label"],
          "text-halo-color": TOKENS["--atlas-land"],
          "text-halo-width": 1,
        },
      },
    ],
  };
}
