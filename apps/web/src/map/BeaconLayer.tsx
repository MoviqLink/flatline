import { useEffect } from "react";
import type { BeaconCell, ReplayBundle } from "@flatline/catalog-types";
import { useOptionalBeaconLayers } from "../beacons/layers.js";
import type { MapLike } from "./map-types.js";

/** The validator's floor: a smaller cell is never drawn. */
const MIN_CELL_KM = 100;

export const beaconLayerId = (family: string): string => `beacon-${family}`;

/** The families present in the bundle's beacon cells, sorted. Nothing is listed by hand. */
export function beaconFamilies(bundle: Pick<ReplayBundle, "beaconCells">): string[] {
  const found = new Set<string>();
  for (const cells of Object.values(bundle.beaconCells)) for (const c of cells) found.add(c.family);
  return [...found].sort();
}

const cellKey = (c: BeaconCell): string => `${c.family}|${c.cellId}`;

/** Largest count each cell holds in any bin: the reference its devices fade from. */
export function peakCounts(bundle: Pick<ReplayBundle, "beaconCells">): Map<string, number> {
  const peaks = new Map<string, number>();
  for (const cells of Object.values(bundle.beaconCells)) {
    for (const c of cells) peaks.set(cellKey(c), Math.max(peaks.get(cellKey(c)) ?? 0, c.count));
  }
  return peaks;
}

/**
 * One point per cell given, at the cell centre. No aggregation, no re-binning, no identifier.
 * `fade` is the count relative to the cell's own peak: points dim as devices fall silent.
 */
export function beaconCollection(cells: readonly BeaconCell[], peaks: ReadonlyMap<string, number>) {
  return {
    type: "FeatureCollection" as const,
    features: cells.map((c) => {
      const peak = peaks.get(cellKey(c)) ?? c.count;
      return {
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [c.lon, c.lat] },
        properties: {
          family: c.family,
          count: c.count,
          cellSizeKm: c.cellSizeKm,
          fade: peak > 0 ? Math.min(1, c.count / peak) : 1,
        },
      };
    }),
  };
}

/** The features drawn for one bin: the cells the validator accepts, nothing else. */
export function drawnCollection(bundle: ReplayBundle, bin: number) {
  const cells = (bundle.beaconCells[String(bin)] ?? []).filter(
    (c) => Number.isFinite(c.cellSizeKm) && c.cellSizeKm >= MIN_CELL_KM,
  );
  return beaconCollection(cells, peakCounts(bundle));
}

/**
 * Feeds the beacon source for the selected bin and flips layer visibility. Renders nothing.
 * Inside a BeaconLayersProvider each `beacon-<family>` layer follows its own switch; without
 * one, `on` shows or hides every family layer.
 */
export function BeaconLayer(props: {
  readonly map: MapLike;
  readonly bundle: ReplayBundle;
  readonly bin: number;
  readonly on: boolean;
}): null {
  const { map, bundle, bin, on } = props;
  const layers = useOptionalBeaconLayers();
  const visible = layers?.visible;
  useEffect(() => {
    map.getSource("beacon-cells")?.setData(drawnCollection(bundle, bin));
  }, [map, bundle, bin]);
  useEffect(() => {
    for (const family of beaconFamilies(bundle)) {
      const shown = visible === undefined ? on : visible[family] === true;
      map.setLayoutProperty(beaconLayerId(family), "visibility", shown ? "visible" : "none");
    }
  }, [map, bundle, on, visible]);
  return null;
}
