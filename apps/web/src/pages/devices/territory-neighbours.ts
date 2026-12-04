import type { Position } from "./territory-layout.js";

export type Proximity = readonly [from: number, to: number, km: number, bridge?: true];
type Unit = readonly [number, number, number];
type Location = { readonly unit: Unit; readonly indices: number[] };
type Axis = 0 | 1 | 2;
interface Branch {
  readonly location: Location;
  readonly left: Branch | null;
  readonly right: Branch | null;
  readonly axis: Axis;
}

function sphere(point: Position): Unit {
  const phi = (point.latitude * Math.PI) / 180;
  const lam = (point.longitude * Math.PI) / 180;
  return [Math.cos(phi) * Math.cos(lam), Math.cos(phi) * Math.sin(lam), Math.sin(phi)];
}

function tree(locations: Location[], axis: Axis = 0): Branch | null {
  if (locations.length === 0) return null;
  locations.sort((a, b) => a.unit[axis] - b.unit[axis]);
  const mid = Math.floor(locations.length / 2);
  const next = ((axis + 1) % 3) as Axis;
  return {
    location: locations[mid]!,
    axis,
    left: tree(locations.slice(0, mid), next),
    right: tree(locations.slice(mid + 1), next),
  };
}

function nearest(root: Branch | null, home: Location, limit: number) {
  const best: { location: Location; chord: number }[] = [];
  function search(branch: Branch | null): void {
    if (branch === null) return;
    const { location, axis, left, right } = branch;
    const delta = home.unit[axis] - location.unit[axis];
    const along = delta < 0 ? left : right;
    const across = delta < 0 ? right : left;
    if (location !== home) {
      const chord = home.unit.reduce(
        (sum, component, i) => sum + (component - location.unit[i]!) ** 2,
        0,
      );
      if (best.length < limit || chord < best.at(-1)!.chord) {
        best.push({ location, chord });
        best.sort((a, b) => a.chord - b.chord);
        if (best.length > limit) best.pop();
      }
    }
    search(along);
    if (best.length < limit || delta ** 2 <= best.at(-1)!.chord) search(across);
  }
  search(root);
  return best;
}

/** Nearest neighbours on the sphere, independently per layer. Shared coordinates keep their published position. */
export function proximityLinks(
  points: readonly Position[],
  layerOf: (index: number) => string,
  localCount = 1,
  localKm = 250,
): Proximity[] {
  const layers = new Map<string, Map<string, Location>>();
  points.forEach((point, index) => {
    const layer = layerOf(index);
    const locations = layers.get(layer) ?? new Map<string, Location>();
    layers.set(layer, locations);
    const key = `${point.longitude}:${point.latitude}`;
    const existing = locations.get(key);
    if (existing) existing.indices.push(index);
    else locations.set(key, { unit: sphere(point), indices: [index] });
  });
  const result = new Map<string, Proximity>();
  for (const layer of layers.values()) {
    const root = tree([...layer.values()]);
    for (const location of layer.values()) {
      nearest(root, location, localCount).forEach(({ location: match, chord }, rank) => {
        const km = 12742 * Math.asin(Math.min(1, Math.sqrt(chord) / 2));
        if (rank > 0 && km > localKm) return;
        for (const index of location.indices) {
          const other = match.indices[0]!;
          const pair = [Math.min(index, other), Math.max(index, other)] as const;
          result.set(pair.join(":"), [...pair, km]);
        }
      });
    }
  }
  return [...result.values()];
}
