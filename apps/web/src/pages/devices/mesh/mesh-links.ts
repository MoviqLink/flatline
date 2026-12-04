import { connectComponents } from "../territory-bridges.js";
import { proximityLinks, type Proximity } from "../territory-neighbours.js";
import type { TerritoryNode } from "../territory-types.js";

const cached = new WeakMap<readonly TerritoryNode[], Proximity[]>();
export function meshLinks(nodes: readonly TerritoryNode[]) {
  let links = cached.get(nodes);
  if (!links) {
    links = connectComponents(
      nodes,
      proximityLinks(nodes, () => "all", 3, Infinity),
    );
    cached.set(nodes, links);
  }
  return links;
}
