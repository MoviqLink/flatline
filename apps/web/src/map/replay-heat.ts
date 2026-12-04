import type { ReplayBundle } from "@flatline/catalog-types";
import type { FillLayerSpecification, LineLayerSpecification } from "maplibre-gl";
import { TOKENS } from "../styles/tokens.js";
import { peakCounts } from "./BeaconLayer.js";

export const REPLAY_HEAT = "replay-connectivity";
const PROBES = "ripe-atlas-probes";
const EXPLAINED_KM_MINIMUM = 100;
const KM_PER_DEGREE = 111.32;

export const replayHeatReference = (bundle: ReplayBundle): ReadonlyMap<string, number> =>
  peakCounts(bundle);

export function replayHeat(
  bundle: ReplayBundle,
  bin: number,
  baseline: ReadonlyMap<string, number>,
) {
  const key = String(bin);
  const expected = bundle.familyCounts[key]?.[PROBES]?.expected?.value;
  const cells = expected === undefined || expected <= 0 ? [] : (bundle.beaconCells[key] ?? []);
  const features = cells.flatMap((cell) => {
    if (cell.family !== PROBES || cell.cellSizeKm < EXPLAINED_KM_MINIMUM) return [];
    const peak = baseline.get(`${cell.family}|${cell.cellId}`) ?? 0;
    const match = /^(\d+)\/(-?\d+)$/.exec(cell.cellId);
    if (match === null || peak <= 0) return [];
    // The catalog grid uses one-degree latitude bands and whole-degree widths per band.
    const south = Number(match[2]);
    const edge = Math.max(Math.abs(south), Math.abs(south + 1));
    const step = Math.min(
      360,
      Math.ceil(cell.cellSizeKm / (KM_PER_DEGREE * Math.cos((edge * Math.PI) / 180))),
    );
    const west = -180 + Number(match[1]) * step;
    const east = Math.min(180, west + step);
    return [
      {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [west, south],
              [east, south],
              [east, south + 1],
              [west, south + 1],
              [west, south],
            ],
          ],
        },
        properties: { share: cell.count / peak },
      },
    ];
  });
  return { type: "FeatureCollection", features };
}

export const replayHeatLayers: readonly (FillLayerSpecification | LineLayerSpecification)[] = [
  {
    id: REPLAY_HEAT,
    type: "fill",
    source: REPLAY_HEAT,
    paint: {
      "fill-color": [
        "interpolate",
        ["linear"],
        ["get", "share"],
        0,
        TOKENS["--signal"],
        1,
        TOKENS["--light"],
      ],
      "fill-opacity": ["interpolate", ["linear"], ["get", "share"], 0, 0.22, 1, 0.82],
    },
  },
  {
    id: `${REPLAY_HEAT}-lines`,
    type: "line",
    source: REPLAY_HEAT,
    paint: { "line-color": TOKENS["--signal"], "line-width": 0.8, "line-opacity": 0.75 },
  },
];
