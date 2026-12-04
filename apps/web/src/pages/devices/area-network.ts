import type { BeaconCell, ReplayBundle } from "@flatline/catalog-types";

export const NETWORK_FAMILY = "ripe-atlas-probes";
const radians = Math.PI / 180;
const MIN_PROBES = 5;
const MAX_KM = 250;

export function areaFrames(bundle: ReplayBundle, zone: string) {
  const allowed = new Map<string, BeaconCell>();
  const frames = bundle.bins.map((bin) => {
    const cells = bundle.beaconCells[String(bin)];
    const used = bundle.results[zone]?.[String(bin)]?.witnesses.used;
    if (!cells || !used?.includes(NETWORK_FAMILY)) return null;
    const frame = new Map<string, number>();
    for (const cell of cells) {
      if (cell.zone !== zone || cell.family !== NETWORK_FAMILY || cell.cellSizeKm < 100) continue;
      frame.set(cell.cellId, cell.count);
      if (cell.count >= MIN_PROBES) allowed.set(cell.cellId, cell);
    }
    return frame;
  });
  return { frames, cells: [...allowed.values()].sort((a, b) => a.lat - b.lat || a.lon - b.lon) };
}

/** Two closest neighbours within the distance limit. Cells are sorted by latitude. */
export function nearbyLinks(cells: readonly BeaconCell[]): readonly [number, number][] {
  const candidates: { j: number; km: number }[][] = cells.map(() => []);
  for (const [i, a] of cells.entries()) {
    for (let j = i + 1; j < cells.length; j++) {
      const b = cells[j]!;
      if ((b.lat - a.lat) * 111 > MAX_KM) break;
      const lat = (b.lat - a.lat) * radians;
      const lon = (b.lon - a.lon) * radians;
      const half =
        Math.sin(lat / 2) ** 2 +
        Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(lon / 2) ** 2;
      const km = 12742 * Math.asin(Math.min(1, Math.sqrt(half)));
      if (km > MAX_KM) continue;
      candidates[i]!.push({ j, km });
      candidates[j]!.push({ j: i, km });
    }
  }
  const links: [number, number][] = [];
  const seen = new Set<string>();
  candidates.forEach((list, i) => {
    for (const { j } of list.sort((a, b) => a.km - b.km).slice(0, 2)) {
      const key = `${Math.min(i, j)}:${Math.max(i, j)}`;
      if (!seen.has(key)) {
        seen.add(key);
        links.push([i, j]);
      }
    }
  });
  return links;
}

export type Change = "higher" | "lower" | "same" | "unknown";
export function change(now: number | undefined, previous: number | undefined): Change {
  if (now === undefined || previous === undefined) return "unknown";
  return now > previous ? "higher" : now < previous ? "lower" : "same";
}
