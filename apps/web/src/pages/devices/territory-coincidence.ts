import { simultaneousGroups } from "./territory-layout.js";
import { proximityLinks, type Proximity } from "./territory-neighbours.js";
import type { TerritoryNode } from "./territory-types.js";

export const COINCIDENCE_KM = 25;

/** Compare only apparatus with an explicit disconnection in this interval. */
export function nearbyDisconnections(
  nodes: readonly TerritoryNode[],
  dropped: ReadonlySet<number>,
): Proximity[] {
  const indices = [...dropped];
  if (indices.length < 2) return [];
  const points = indices.map((i) => nodes[i]!);
  const links: Proximity[] = proximityLinks(points, () => "disconnected", 3, COINCIDENCE_KM)
    .filter(([, , km]) => km <= COINCIDENCE_KM)
    .map(([a, b, km]) => [indices[a]!, indices[b]!, km]);
  const positions = new Map<string, number>();
  for (const i of indices) {
    const { latitude, longitude } = nodes[i]!;
    const key = `${latitude}:${longitude}`;
    const previous = positions.get(key);
    if (previous !== undefined) links.push([previous, i, 0]);
    else positions.set(key, i);
  }
  return links;
}

export const coincidenceGroups = (nodes: readonly TerritoryNode[], dropped: ReadonlySet<number>) =>
  simultaneousGroups(dropped, nearbyDisconnections(nodes, dropped));
