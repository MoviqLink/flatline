import { addLinkHalos } from "./atlas-heat-links.js";
import { addProtocol, MercatorCoordinate, removeProtocol } from "maplibre-gl";
import type { Map as LibreMap } from "maplibre-gl";
import { TOKENS } from "../../styles/tokens.js";
import type { Presence, TerritoryNode } from "./territory-types.js";

const SIZE = 96;
const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const green = rgb(TOKENS["--stable"]);
const amber = rgb(TOKENS["--watch"]);
const red = rgb(TOKENS["--confirmed"]);
let sequence = 0;

// Both states use the same compact kernel. Unknown samples have zero weight.
export function addLocalHeat(
  map: LibreMap,
  nodes: readonly TerritoryNode[],
  states: readonly Presence[],
) {
  const scheme = "flatline-heat-" + ++sequence;
  const samples = nodes.flatMap((node, i) => {
    const state = states[i];
    if (state !== "quiet" && state !== "reporting") return [];
    const p = MercatorCoordinate.fromLngLat([node.longitude, node.latitude]);
    return [
      {
        x: p.x,
        y: p.y,
        radius: 9000 * p.meterInMercatorCoordinateUnits(),
        down: state === "quiet",
      },
    ];
  });
  addProtocol(scheme, async ({ url }, controller) => {
    controller.signal.throwIfAborted();
    const [z, x, y] = new URL(url).pathname.slice(1).split("/").map(Number) as [
      number,
      number,
      number,
    ];
    const tiles = 2 ** z;
    const up = new Float32Array(SIZE * SIZE);
    const down = new Float32Array(SIZE * SIZE);
    for (const point of samples) {
      let dx = point.x * tiles - x;
      dx -= tiles * Math.round((dx - 0.5) / tiles);
      const px = dx * SIZE;
      const py = (point.y * tiles - y) * SIZE;
      const r = Math.min(20, Math.max(1.1, point.radius * tiles * SIZE));
      if (px < -r || px > SIZE + r || py < -r || py > SIZE + r) continue;
      const field = point.down ? down : up;
      for (let j = Math.max(0, Math.floor(py - r)); j < Math.min(SIZE, py + r); j++) {
        for (let i = Math.max(0, Math.floor(px - r)); i < Math.min(SIZE, px + r); i++) {
          const weight = 1 - ((i + 0.5 - px) ** 2 + (j + 0.5 - py) ** 2) / r ** 2;
          const k = j * SIZE + i;
          if (weight > 0) field[k] = field[k]! + weight ** 2;
        }
      }
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext("2d")!;
    const pixels = ctx.createImageData(SIZE, SIZE);
    for (let k = 0; k < up.length; k++) {
      const total = up[k]! + down[k]!;
      if (!total) continue;
      const loss = down[k]! / total;
      const color = loss < 0.5 ? green : loss < 0.7 ? amber : red;
      for (let channel = 0; channel < 3; channel++) pixels.data[k * 4 + channel] = color[channel]!;
      pixels.data[k * 4 + 3] = 170 * (1 - Math.exp(-1.3 * total));
    }
    ctx.putImageData(pixels, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Heat tile encoding failed")))),
    );
    controller.signal.throwIfAborted();
    return { data: await blob.arrayBuffer() };
  });
  map.addSource(scheme, {
    type: "raster",
    tileSize: 256,
    tiles: [scheme + "://tile/{z}/{x}/{y}"],
    maxzoom: 19,
  });
  map.addLayer(
    { id: scheme, type: "raster", source: scheme, paint: { "raster-fade-duration": 0 } },
    "atlas-region-border",
  );
  const links = scheme + "-links";
  addLinkHalos(map, nodes, states, links);
  let removed = false;
  map.once("remove", () => {
    removed = true;
  });
  return () => {
    if (!removed && map.getLayer(links)) map.removeLayer(links);
    if (!removed && map.getSource(links)) map.removeSource(links);
    if (!removed && map.getLayer(scheme)) map.removeLayer(scheme);
    if (!removed && map.getSource(scheme)) map.removeSource(scheme);
    removeProtocol(scheme);
  };
}
