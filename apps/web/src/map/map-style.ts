// The whole map style, built in code. No sprite, no glyphs, no symbol layer, no tile server.
import type { StyleSpecification } from "maplibre-gl";
import { AIRPORTS_SOURCE, airportsLayer, airportsSource } from "./public-airports.js";
import { DROP_LAYER, DROP_SOURCE } from "./drop-areas.js";
import { TOKENS } from "../styles/tokens.js";
import { HATCH_IMAGE_ID } from "./hatch.js";
import { REPLAY_HEAT, replayHeatLayers } from "./replay-heat.js";

/** A relative URL of the country file, or the shapes themselves. */
export type CountrySource = string | object;

export interface StyleOptions {
  /** Paint transition in ms. 0 when the user prefers reduced motion. Never above 200. */
  readonly transitionMs?: number;
  readonly replayHeat?: boolean;
  readonly airports?: boolean;
}

const covered = ["boolean", ["feature-state", "covered"], false];
const hatched = ["boolean", ["feature-state", "hatched"], false];
const level = ["string", ["feature-state", "level"], ""];
const lit = ["all", covered, ["!", hatched]];

const lineFor = (id: string, color: string, test: unknown, extra: object = {}) => ({
  id,
  type: "line" as const,
  source: "countries",
  paint: {
    "line-color": color,
    "line-width": 1.5,
    "line-opacity": ["case", test, 1, 0],
    ...extra,
  },
});

/**
 * `families` are the families present in the bundle's beacon cells: one hidden circle layer each.
 * Nothing is listed by hand here. Opacity follows the cell's `fade` property (0 to 1).
 */
export function buildMapStyle(
  countrySource: CountrySource,
  hatchImageDataUrl: string,
  families: readonly string[] = [],
  options: StyleOptions = {},
): StyleSpecification {
  const data = countrySource as never;
  const beaconLayers = families.map((family) => ({
    id: `beacon-${family}`,
    type: "circle" as const,
    source: "beacon-cells",
    filter: ["==", ["get", "family"], family],
    layout: { visibility: "none" as const },
    paint: {
      "circle-color": TOKENS["--light"],
      "circle-opacity": ["+", 0.2, ["*", 0.6, ["number", ["get", "fade"], 1]]],
      // Round dots sized by the square root of their count, with a soft halo: the one blur allowed.
      "circle-radius": ["+", 3, ["*", 1.5, ["sqrt", ["number", ["get", "count"], 1]]]],
      "circle-blur": 0.35,
      "circle-stroke-width": 5,
      "circle-stroke-color": TOKENS["--light"],
      "circle-stroke-opacity": 0.18,
    },
  }));
  const style = {
    version: 8,
    name: "flatline-night",
    transition: { duration: Math.min(200, Math.max(0, options.transitionMs ?? 200)), delay: 0 },
    metadata: {
      "flatline:hatch-image": HATCH_IMAGE_ID,
      "flatline:hatch-data-url": hatchImageDataUrl,
    },
    sources: {
      countries: { type: "geojson", data, promoteId: "iso2" },
      ...(options.replayHeat
        ? { [REPLAY_HEAT]: { type: "geojson", data: { type: "FeatureCollection", features: [] } } }
        : {}),
      "beacon-cells": { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      [DROP_SOURCE]: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      ...(options.airports ? { [AIRPORTS_SOURCE]: airportsSource } : {}),
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": TOKENS["--night"] } },
      // Every country is land. Land that is not covered has no name and no state.
      { id: "land", type: "fill", source: "countries", paint: { "fill-color": TOKENS["--land"] } },
      {
        id: "land-outline",
        type: "line",
        source: "countries",
        paint: { "line-color": TOKENS["--hairline"], "line-width": 0.5 },
      },
      {
        id: "countries-fill",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": TOKENS["--light"],
          "fill-opacity": [
            "case",
            ["all", lit, ["!=", level, "confirmed"]],
            ["number", ["feature-state", "litOpacity"], 0],
            0,
          ],
        },
      },
      {
        id: "countries-stale",
        type: "fill",
        source: "countries",
        paint: {
          "fill-pattern": HATCH_IMAGE_ID,
          "fill-opacity": ["case", ["all", covered, hatched], 1, 0],
        },
      },
      lineFor("countries-outline", TOKENS["--hairline"], covered, { "line-width": 1 }),
      lineFor("countries-outline-confirmed", TOKENS["--confirmed"], [
        "all",
        lit,
        ["==", level, "confirmed"],
      ]),
      lineFor("countries-outline-watch", TOKENS["--watch"], ["all", lit, ["==", level, "watch"]], {
        "line-dasharray": [2, 2],
      }),
      ...(options.replayHeat ? replayHeatLayers : []),
      ...beaconLayers,
      ...(options.airports ? [airportsLayer] : []),
      {
        // A ring per area with drops, sized by the square root of how many: empty until fed.
        id: DROP_LAYER,
        type: "circle",
        source: DROP_SOURCE,
        paint: {
          "circle-color": TOKENS["--signal"],
          "circle-opacity": 0.12,
          "circle-radius": ["+", 4, ["*", 2.5, ["sqrt", ["number", ["get", "drops"], 1]]]],
          "circle-stroke-width": 1.5,
          "circle-stroke-color": TOKENS["--signal"],
        },
      },
    ],
  };
  return style as unknown as StyleSpecification;
}
