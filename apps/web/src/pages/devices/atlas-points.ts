import type { AtlasCollection } from "./atlas-collection.js";
import type { Map as LibreMap } from "maplibre-gl";
import { TOKENS as C } from "../../styles/tokens.js";
import type { Presence, TerritoryNode } from "./territory-types.js";

export function asPoints(
  nodes: readonly TerritoryNode[],
  statuses: readonly Presence[],
  members?: ReadonlySet<string>,
): AtlasCollection {
  return {
    type: "FeatureCollection",
    features: nodes.flatMap((node, i) =>
      members && !members.has(node.id)
        ? []
        : [
            {
              type: "Feature",
              properties: { id: node.id, status: statuses[i] ?? "unknown" },
              geometry: { type: "Point", coordinates: [node.longitude, node.latitude] },
            },
          ],
    ),
  };
}

export function addDevicePoints(map: LibreMap) {
  map.addSource("atlas-devices", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: "atlas-single",
    type: "circle",
    source: "atlas-devices",
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 3, 9, 5, 16, 7],
      "circle-color": [
        "match",
        ["get", "status"],
        "quiet",
        C["--confirmed"],
        "reporting",
        C["--stable"],
        C["--stale"],
      ],
      "circle-stroke-color": C["--panel"],
      "circle-stroke-width": 1.3,
    },
  });
}
export function clickedPoint(
  map: LibreMap,
  point: { x: number; y: number },
  current: string | null,
  onSelect: (id: string) => void,
) {
  const hits = map.queryRenderedFeatures(
    [
      [point.x - 4, point.y - 4],
      [point.x + 4, point.y + 4],
    ],
    { layers: ["atlas-single"] },
  );
  const first = hits[0];
  if (!first || first.geometry.type !== "Point") return;
  const ids = [
    ...new Set(
      hits.filter((f) => f.layer.id === "atlas-single").map((f) => String(f.properties.id)),
    ),
  ];
  const next = ids[(ids.indexOf(current ?? "") + 1) % ids.length];
  if (next) onSelect(next);
}
