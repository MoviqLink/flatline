import { MercatorCoordinate } from "maplibre-gl";
import { meshLinks } from "./mesh-links.js";
import type { Presence, TerritoryNode } from "../territory-types.js";

const DEVICE_HEIGHT = 5_500;
const STEPS = 10;
const PICK_RADIUS = 8;

type View = { matrix: ArrayLike<number>; width: number; height: number };

export function meshGeometry(nodes: readonly TerritoryNode[]) {
  const points = nodes.map(({ longitude, latitude }) =>
    MercatorCoordinate.fromLngLat([longitude, latitude], DEVICE_HEIGHT),
  );
  const vertices = new Float32Array(points.length * 3);
  for (const [index, point] of points.entries())
    vertices.set([point.x, point.y, point.z], 3 * index);
  const links = meshLinks(nodes);
  const arcs = new Float32Array(links.length * STEPS * 6);
  let out = 0;
  for (const [a, b, km] of links) {
    const from = points[a]!;
    const to = points[b]!;
    const unit = (from.meterInMercatorCoordinateUnits() + to.meterInMercatorCoordinateUnits()) / 2;
    const rise = unit * Math.min(42_000, 1_800 + km * 135);
    for (let step = 0; step < STEPS; step++) {
      for (const t of [step / STEPS, (step + 1) / STEPS]) {
        arcs[out++] = from.x + (to.x - from.x) * t;
        arcs[out++] = from.y + (to.y - from.y) * t;
        arcs[out++] = from.z + (to.z - from.z) * t + Math.sin(Math.PI * t) * rise;
      }
    }
  }
  return { nodes, links, vertices, arcs };
}

export type MeshGeometry = ReturnType<typeof meshGeometry>;

export function meshStyles(
  mesh: MeshGeometry,
  statuses: readonly Presence[],
  dropped: ReadonlySet<number>,
) {
  const state = (index: number) => statuses[index] ?? "unknown";
  const nodeStyles = Float32Array.from(mesh.nodes, (_, index) => {
    const status = state(index);
    if (status === "reporting") return 1;
    if (status === "quiet") return dropped.has(index) ? 3 : 2;
    return 0;
  });
  const edgeStyles = new Float32Array(mesh.links.length * STEPS * 2);
  mesh.links.forEach(([a, b], i) => {
    const from = state(a);
    const to = state(b);
    const grade = from === to && from === "reporting" ? 1 : from === to && from === "quiet" ? 2 : 0;
    edgeStyles.fill(grade, i * STEPS * 2, (i + 1) * STEPS * 2);
  });
  return { nodeStyles, edgeStyles };
}

export function pickMesh(
  mesh: MeshGeometry,
  view: View,
  x: number,
  y: number,
  selectedId: string | null,
) {
  const { matrix, width, height } = view;
  const candidates: { id: string; distance: number }[] = [];
  for (const [i, node] of mesh.nodes.entries()) {
    const a = mesh.vertices[3 * i]!;
    const b = mesh.vertices[3 * i + 1]!;
    const c = mesh.vertices[3 * i + 2]!;
    const w = matrix[3]! * a + matrix[7]! * b + matrix[11]! * c + matrix[15]!;
    if (w <= 0) continue;
    const depth = (matrix[2]! * a + matrix[6]! * b + matrix[10]! * c + matrix[14]!) / w;
    if (depth < -1 || depth > 1) continue;
    const px =
      (0.5 + (matrix[0]! * a + matrix[4]! * b + matrix[8]! * c + matrix[12]!) / (2 * w)) * width;
    const py =
      (0.5 - (matrix[1]! * a + matrix[5]! * b + matrix[9]! * c + matrix[13]!) / (2 * w)) * height;
    const distance = Math.hypot(x - px, y - py);
    if (distance <= PICK_RADIUS) candidates.push({ id: node.id, distance });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id));
  const selected = candidates.findIndex(({ id }) => id === selectedId);
  return candidates[(selected + 1) % candidates.length]?.id ?? null;
}
