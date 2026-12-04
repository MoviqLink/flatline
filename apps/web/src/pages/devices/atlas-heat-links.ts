import type { Map as LibreMap } from "maplibre-gl";
import { TOKENS as C } from "../../styles/tokens.js";
import type { Presence, TerritoryNode } from "./territory-types.js";
import { meshLinks } from "./mesh/mesh-links.js";

// Keep the ground glow local. Long bridges still connect the geographic mesh.
export function addLinkHalos(
  map: LibreMap,
  nodes: readonly TerritoryNode[],
  states: readonly Presence[],
  source: string,
) {
  map.addSource(source, {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: meshLinks(nodes).flatMap(([a, b, km]) => {
        const first = states[a],
          second = states[b];
        if (km > 18 || first !== second || (first !== "reporting" && first !== "quiet")) return [];
        return [
          {
            type: "Feature" as const,
            properties: { state: first },
            geometry: {
              type: "LineString" as const,
              coordinates: [a, b].map((i) => [nodes[i]!.longitude, nodes[i]!.latitude]),
            },
          },
        ];
      }),
    },
  });
  map.addLayer(
    {
      id: source,
      type: "line",
      source,
      layout: { "line-cap": "round" },
      paint: {
        "line-color": ["match", ["get", "state"], "reporting", C["--stable"], C["--confirmed"]],
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 3, 7, 9, 13, 16],
        "line-blur": 3,
        "line-opacity": 0.32,
      },
    },
    "atlas-region-border",
  );
}
