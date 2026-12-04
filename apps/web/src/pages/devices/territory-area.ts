import type { BeaconCell, ReplayBundle } from "@flatline/catalog-types";
import { areaFrames, change } from "./area-network.js";
import { TERRITORY_NEAR_KM, simultaneousGroups } from "./territory-layout.js";

import { proximityLinks, type Proximity } from "./territory-neighbours.js";

export interface AreaLayer {
  readonly cells: readonly BeaconCell[];
  readonly links: readonly Proximity[];
  readonly current: ReadonlyMap<string, number> | null;
  readonly previous: ReadonlyMap<string, number> | null;
}

export const EMPTY_AREAS: AreaLayer = { cells: [], links: [], current: null, previous: null };

export function territoryAreas(bundle: ReplayBundle | null, zone: string, index: number) {
  if (bundle === null) return { layer: EMPTY_AREAS, groups: [], time: null, previousAt: null };
  const { cells, frames } = areaFrames(bundle, zone);
  const current = frames[index] ?? null;
  const previous = frames[index - 1] ?? null;
  const present = cells.filter((cell) => current?.has(cell.cellId) || previous?.has(cell.cellId));
  const links = proximityLinks(
    present.map((cell) => ({ longitude: cell.lon, latitude: cell.lat })),
    () => "ripe-atlas",
  );
  const changes = new Set(
    present.flatMap((cell, i) =>
      change(current?.get(cell.cellId), previous?.get(cell.cellId)) === "lower" ? [i] : [],
    ),
  );
  const layer: AreaLayer = { cells: present, links, current, previous };
  return {
    layer,
    groups: simultaneousGroups(
      changes,
      links.filter(([, , km]) => km <= TERRITORY_NEAR_KM),
    ),
    time: current === null ? null : (bundle.bins[index] ?? null),
    previousAt: previous === null ? null : (bundle.bins[index - 1] ?? null),
  };
}

export const displayAreaCount = (value: number | undefined): string | number =>
  value === undefined ? "—" : value > 0 && value < 5 ? "<5" : value;
