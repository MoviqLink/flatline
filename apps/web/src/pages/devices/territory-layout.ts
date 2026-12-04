import { territoryExtent } from "./territory-extent.js";
import { connectComponents } from "./territory-bridges.js";
import { utcStamp } from "../../ui/time.js";
import { proximityLinks } from "./territory-neighbours.js";
import type { CountryFeature } from "../../map/countries.js";
import type { Presence, TerritoryNode } from "./territory-types.js";

export interface Position {
  readonly longitude: number;
  readonly latitude: number;
}

export const TERRITORY_NEAR_KM = 250;
export const TERRITORY_W = 560;
export const TERRITORY_H = 420;
export function nodeLinks(nodes: readonly TerritoryNode[]) {
  return connectComponents(
    nodes,
    proximityLinks(
      nodes,
      (i) => {
        const node = nodes[i]!;
        return `${node.sourceId}:${node.locationPrecision}`;
      },
      3,
      80,
    ),
  );
}

type Ring = readonly (readonly number[])[];
export function territoryLayout(
  feature: CountryFeature | undefined,
  positions: readonly Position[],
  all = false,
  focus: Position | null = null,
) {
  const extent = territoryExtent(feature, positions, all, focus);
  if (extent === null) return null;
  const midX = (extent.w + extent.e) / 2;
  const midY = (extent.s + extent.n) / 2;
  const cos = Math.max(0.1, Math.cos((midY * Math.PI) / 180));
  const scale = Math.min(
    (TERRITORY_W - 46) / Math.max(2, (extent.e - extent.w) * cos),
    (TERRITORY_H - 54) / Math.max(2, extent.n - extent.s),
  );
  const xy = (lon: number, lat: number) =>
    [TERRITORY_W / 2 + (lon - midX) * cos * scale, TERRITORY_H / 2 - (lat - midY) * scale] as const;
  const geo = feature?.geometry;
  const polygons = (
    geo?.type === "MultiPolygon"
      ? geo.coordinates
      : geo?.type === "Polygon"
        ? [geo.coordinates]
        : []
  ) as Ring[][];
  const path = polygons
    .flatMap((poly) =>
      poly.map(
        (ring) =>
          ring
            .map(([lon, lat], index) => {
              const [x, y] = xy(lon!, lat!);
              return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
            })
            .join("") + "Z",
      ),
    )
    .join("");
  return { path, xy, radius: (km: number) => (scale * km) / 111 };
}

export const presenceAt = (node: TerritoryNode, at: number | null): Presence => {
  if (at === null) return "unknown";
  return (
    node.observations.find((item) => item.observedAt === at)?.status ??
    (node.statusObservedAt === at ? node.status : "unknown")
  );
};

export function simultaneousGroups(
  changes: ReadonlySet<number>,
  links: readonly (readonly [number, number, ...unknown[]])[],
): number[][] {
  const groups = new Map<number, Set<number>>();
  for (const [a, b] of links) {
    if (!changes.has(a) || !changes.has(b)) continue;
    const left = groups.get(a);
    const right = groups.get(b);
    if (left !== undefined && left === right) continue;
    const joined = new Set([a, b, ...(left ?? []), ...(right ?? [])]);
    for (const member of joined) groups.set(member, joined);
  }
  return [...new Set(groups.values())].map((group) => [...group]);
}

export function connectionGroups(nodes: readonly TerritoryNode[], drops: ReadonlySet<number>) {
  if (drops.size < 2) return [];
  return simultaneousGroups(
    drops,
    nodeLinks(nodes).filter(([, , km, bridge]) => !bridge && km <= TERRITORY_NEAR_KM),
  );
}

export const archiveTime = (nodes: readonly TerritoryNode[], time: number): string =>
  nodes.some((node) =>
    node.observations.some(
      (sample) => sample.observedAt === time && sample.timePrecision === "day",
    ),
  )
    ? `${utcStamp(time).slice(0, 10)} UTC`
    : utcStamp(time);
export function lightState(
  node: TerritoryNode,
  at: number | null,
  dropped: boolean,
  inventoryDate: boolean,
) {
  const observed = node.observations.find((item) => item.observedAt === at);
  if (inventoryDate) {
    const inventory =
      observed?.timePrecision === "day" ? observed.metrics["inventoryConnected"] : null;
    if (inventory === 1) return "reporting";
    return inventory === 0 ? "quiet" : "unknown";
  }
  if (dropped) return "quiet";
  return presenceAt(node, at) === "reporting" ? "reporting" : "unknown";
}
