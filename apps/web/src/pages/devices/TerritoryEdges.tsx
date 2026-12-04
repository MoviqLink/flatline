import { COINCIDENCE_KM, nearbyDisconnections } from "./territory-coincidence.js";
import { memo, type ReactElement } from "react";
import { change } from "./area-network.js";
import type { AreaLayer } from "./territory-area.js";
import { TERRITORY_NEAR_KM } from "./territory-layout.js";
import type { Proximity } from "./territory-neighbours.js";
import type { TerritoryNode } from "./territory-types.js";

type Project = (lon: number, lat: number) => readonly [number, number];

export const TerritoryEdges = memo(function TerritoryEdges(props: {
  readonly project: Project;
  readonly nodes: readonly TerritoryNode[];
  readonly links: readonly Proximity[];
  readonly areas: AreaLayer;
  readonly dropping: ReadonlySet<number>;
}): ReactElement {
  const local: string[] = [];
  const long: string[] = [];
  const bridges: string[] = [];
  const drops: string[] = [];
  const add = (
    a: readonly [number, number],
    b: readonly [number, number],
    km: number,
    bothDropped: boolean,
    bridge = false,
  ) => {
    const path = `M${a[0].toFixed(2)} ${a[1].toFixed(2)}L${b[0].toFixed(2)} ${b[1].toFixed(2)}`;
    const bucket = bridge ? bridges : km > TERRITORY_NEAR_KM ? long : bothDropped ? drops : local;
    bucket.push(path);
  };
  for (const [i, j, km, bridge] of props.links) {
    const a = props.nodes[i]!;
    const b = props.nodes[j]!;
    add(
      props.project(a.longitude, a.latitude),
      props.project(b.longitude, b.latitude),
      km,
      false,
      bridge,
    );
  }
  for (const [i, j, km] of nearbyDisconnections(props.nodes, props.dropping)) {
    const a = props.nodes[i]!;
    const b = props.nodes[j]!;
    if (km <= COINCIDENCE_KM)
      add(props.project(a.longitude, a.latitude), props.project(b.longitude, b.latitude), km, true);
  }
  for (const [i, j, km] of props.areas.links) {
    const a = props.areas.cells[i]!;
    const b = props.areas.cells[j]!;
    const lower = [a, b].every(
      (cell) =>
        change(props.areas.current?.get(cell.cellId), props.areas.previous?.get(cell.cellId)) ===
        "lower",
    );
    add(props.project(a.lon, a.lat), props.project(b.lon, b.lat), km, lower);
  }
  return (
    <g fill="none" aria-hidden="true">
      <path d={bridges.join("")} className="territory-link" data-bridge="true" />
      <path d={long.join("")} className="territory-link" data-distant="true" />
      <path d={local.join("")} className="territory-link" />
      <path d={drops.join("")} className="territory-link" data-coincident="true" />
    </g>
  );
});
