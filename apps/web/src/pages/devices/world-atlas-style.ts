import { countryLabels } from "./atlas-country-labels.js";
import { zoneName } from "../../copy/zone-name.js";
import type { Language } from "../../i18n/translate.js";
import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import { TOKENS } from "../../styles/tokens.js";
import type { CountryCollection } from "../../map/countries.js";
import { ATLAS_COUNTRIES, atlasStyle } from "./atlas-style.js";
import { countryPoints, type AtlasCountry } from "./world-atlas-data.js";

export const WORLD_COUNTRY_LAYER = "world-hit-countries";
export const WORLD_COUNT_LAYER = "world-device-counts";
export const WORLD_COUNT_SOURCE = "world-inventories";
const COUNT_ZOOM = 3.8;

export function worldAtlasStyle(
  shapes: CountryCollection,
  countries: readonly AtlasCountry[],
  active: readonly string[],
  language: Language = "en",
): StyleSpecification {
  const base = atlasStyle();
  const features = countryPoints(shapes, countries)
    .filter((p) => active.includes(p.code))
    .map(({ longitude, latitude, code, count }) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [longitude, latitude] },
      properties: { code, count, name: zoneName(code, language) },
    }));
  const layers: LayerSpecification[] = [
    ...(base.layers ?? []),
    {
      id: WORLD_COUNTRY_LAYER,
      type: "fill",
      source: ATLAS_COUNTRIES,
      filter: ["in", ["get", "iso2"], ["literal", active]],
      paint: { "fill-color": TOKENS["--signal"], "fill-opacity": 0.18 },
    },
    {
      id: WORLD_COUNT_LAYER,
      source: WORLD_COUNT_SOURCE,
      type: "circle",
      paint: {
        "circle-color": ["step", ["zoom"], TOKENS["--signal"], COUNT_ZOOM, TOKENS["--panel"]],
        "circle-stroke-color": ["step", ["zoom"], TOKENS["--night"], COUNT_ZOOM, TOKENS["--ink"]],
        "circle-stroke-width": 1.2,
        "circle-opacity": 0.86,
        "circle-radius": [
          "step",
          ["zoom"],
          5,
          COUNT_ZOOM,
          ["interpolate", ["linear"], ["get", "count"], 0, 12, 400, 16, 2000, 18, 18000, 25],
        ],
      },
    },
    {
      id: "world-inventory-number",
      type: "symbol",
      source: WORLD_COUNT_SOURCE,
      minzoom: COUNT_ZOOM,
      layout: {
        "text-field": ["to-string", ["coalesce", ["get", "inventoryTotal"], ["get", "count"]]],
        "text-font": ["sans-serif"],
        "text-size": 11,
        "text-allow-overlap": true,
        "text-ignore-placement": true,
      },
      paint: { "text-color": TOKENS["--ink"] },
    },
    {
      id: "world-country-name",
      type: "symbol",
      source: "world-labels",
      layout: {
        "text-field": ["get", "label"],
        "text-font": ["sans-serif"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 0, 10, 5, 14],
        "text-anchor": "top",
        "text-offset": [0, 1.35],
        "text-padding": 5,
        "symbol-sort-key": ["get", "priority"],
      },
      paint: {
        "text-color": TOKENS["--night"],
        "text-halo-color": TOKENS["--ink"],
        "text-halo-width": 1.5,
      },
    },
  ];
  return {
    ...base,
    projection: { type: "globe" },
    sources: {
      ...base.sources,
      "world-labels": { type: "geojson", data: countryLabels(shapes, language) },
      [ATLAS_COUNTRIES]: { type: "geojson", data: shapes as never, promoteId: "iso2" },
      [WORLD_COUNT_SOURCE]: {
        type: "geojson",
        data: { type: "FeatureCollection", features },
      },
    },
    layers,
  };
}
