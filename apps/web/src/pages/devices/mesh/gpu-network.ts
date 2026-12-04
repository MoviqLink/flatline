import type { CustomLayerInterface, Map as LibreMap } from "maplibre-gl";
import type { Presence, TerritoryNode } from "../territory-types.js";
import { createGpu, meshPalette, type MeshColors } from "./gpu-program.js";
import { meshGeometry, meshStyles, pickMesh, type MeshGeometry } from "./mesh-geometry.js";

export type { MeshColors } from "./gpu-program.js";

export interface NetworkLayer extends CustomLayerInterface {
  update(
    nodes: readonly TerritoryNode[],
    statuses: readonly Presence[],
    dropped: ReadonlySet<number>,
    selectedId: string | null,
    colors: MeshColors,
  ): void;
  pick(x: number, y: number, selectedId: string | null): string | null;
}

export function createNetworkLayer(
  nodes: readonly TerritoryNode[],
  statuses: readonly Presence[],
  dropped: ReadonlySet<number>,
  selectedId: string | null,
  colors: MeshColors,
): NetworkLayer {
  let map: LibreMap | null = null;
  let gpu: ReturnType<typeof createGpu> | null = null;
  let mesh: MeshGeometry | null = null;
  let invalidateStyles = true;
  let palette = meshPalette(colors);
  let view: Parameters<typeof pickMesh>[1] | null = null;
  const lose = () => {
    gpu = null;
    view = null;
  };
  const restore = () => map?.triggerRepaint();
  return {
    id: "territory-network",
    type: "custom",
    renderingMode: "3d",
    onAdd(active) {
      map = active;
      const canvas = active.getCanvas();
      canvas.addEventListener("webglcontextlost", lose);
      canvas.addEventListener("webglcontextrestored", restore);
    },
    render(gl, frame) {
      if (gl.isContextLost() || map === null) return;
      const canvas = map.getCanvas();
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width <= 0 || height <= 0) return;
      const initialize = gpu === null;
      gpu ??= createGpu(gl);
      if (initialize || mesh === null || mesh.nodes !== nodes) {
        mesh = mesh?.nodes === nodes ? mesh : meshGeometry(nodes);
        gpu.geometry(mesh);
        invalidateStyles = true;
      }
      if (invalidateStyles && mesh !== null) {
        gpu.styles(meshStyles(mesh, statuses, dropped));
        invalidateStyles = false;
      }
      const matrix = Float32Array.from(frame.defaultProjectionData.mainMatrix);
      // Preserve the geographic anchor as the camera descends to street scale.
      const elevationScale = Math.min(1, 2 ** (6 - map.getZoom()));
      for (let column = 8; column < 12; column++) matrix[column] = matrix[column]! * elevationScale;
      view = { matrix, width, height };
      const active = selectedId === null ? -1 : nodes.findIndex(({ id }) => id === selectedId);
      gpu.draw(matrix, gl.drawingBufferWidth / width, active, palette);
    },
    update(nextNodes, nextStatuses, nextDropped, nextSelection, nextColors) {
      if (
        nodes === nextNodes &&
        statuses === nextStatuses &&
        dropped === nextDropped &&
        selectedId === nextSelection &&
        colors === nextColors
      )
        return;
      if (nextNodes !== nodes) view = null;
      invalidateStyles ||= nextStatuses !== statuses || nextDropped !== dropped;
      if (nextColors !== colors) palette = meshPalette(nextColors);
      nodes = nextNodes;
      statuses = nextStatuses;
      dropped = nextDropped;
      selectedId = nextSelection;
      colors = nextColors;
      map?.triggerRepaint();
    },
    pick(x, y, previous) {
      return mesh === null || view === null ? null : pickMesh(mesh, view, x, y, previous);
    },
    onRemove(active) {
      const canvas = active.getCanvas();
      canvas.removeEventListener("webglcontextlost", lose);
      canvas.removeEventListener("webglcontextrestored", restore);
      gpu?.remove();
      lose();
      map = null;
    },
  };
}
