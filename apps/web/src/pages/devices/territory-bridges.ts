import type { Position } from "./territory-layout.js";
import type { Proximity } from "./territory-neighbours.js";

function distance(a: Position, b: Position): number {
  const rad = Math.PI / 180;
  const half =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(half)));
}

/** Complete the proximity graph using short actual geographic edges from two ordered sweeps. */
export function connectComponents(
  points: readonly Position[],
  edges: readonly Proximity[],
): Proximity[] {
  const parent = points.map((_, i) => i);
  const size = points.map(() => 1);
  let distinct = points.length;
  const root = (i: number): number => {
    while (parent[i] !== i) {
      const current = parent[i]!;
      parent[i] = parent[current]!;
      i = current;
    }
    return i;
  };
  const union = (a: number, b: number): boolean => {
    const x = root(a);
    const y = root(b);
    if (x === y) return false;
    const [large, small] = size[x]! < size[y]! ? [y, x] : [x, y];
    parent[small] = large;
    size[large] = size[large]! + size[small]!;
    distinct -= 1;
    return true;
  };

  const result = [...edges];
  for (const [a, b] of edges) union(a, b);
  if (distinct <= 1) return result;
  const candidates: Proximity[] = [];
  for (const key of ["latitude", "longitude"] as const) {
    const ordered = points.map((_, i) => i).sort((a, b) => points[a]![key] - points[b]![key]);
    for (let i = 1; i < ordered.length; i++) {
      const a = ordered[i - 1]!,
        b = ordered[i]!;
      if (root(a) !== root(b)) candidates.push([a, b, distance(points[a]!, points[b]!), true]);
    }
  }
  for (const edge of candidates.sort((a, b) => a[2] - b[2])) {
    if (union(edge[0], edge[1])) result.push(edge);
    if (distinct <= 1) break;
  }
  return result;
}
