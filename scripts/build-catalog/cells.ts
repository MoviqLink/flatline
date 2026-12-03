// The 100 km grid of the beacon layer. Latitude bands of 1 degree (about 111 km). In each band the
// longitude step is the smallest whole number of degrees that is at least 100 km wide at the edge
// of the band nearest a pole. The position of a cell is its centre, computed from the cell alone.
import type { BeaconCell } from "@flatline/catalog-types";
import { countAt } from "./silence.ts";
import type { ZoneRun } from "./steps.ts";
import type { BuildInput, DevicePosition } from "./types.ts";

export const CELL_SIZE_KM = 100;
const KM_PER_DEGREE = 111.32;

export interface Cell {
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
}

/** Longitude step of the band whose southern edge is `y`. */
export function stepOf(y: number): number {
  const edge = Math.max(Math.abs(y), Math.abs(y + 1));
  const width = KM_PER_DEGREE * Math.cos((edge * Math.PI) / 180);
  return width <= 0 ? 360 : Math.min(360, Math.ceil(CELL_SIZE_KM / width));
}

export function cellOf(lat: number, lon: number): Cell {
  const y = Math.min(89, Math.floor(lat));
  const step = stepOf(y);
  const x = Math.floor(((((lon + 180) % 360) + 360) % 360) / step);
  const centreLon = Math.min(180, -180 + (x + 0.5) * step);
  return { id: `${String(x)}/${String(y)}`, lat: y + 0.5, lon: centreLon };
}

interface Group {
  readonly cell: Cell;
  readonly family: string;
  readonly members: { readonly zone: string; readonly id: string }[];
}

/** Devices grouped by Family and cell, in a stable order. Families with no position have none. */
export function groupDevices(devices: readonly DevicePosition[]): Group[] {
  const groups = new Map<string, Group>();
  for (const d of devices) {
    if (!Number.isFinite(d.lat) || !Number.isFinite(d.lon)) continue;
    const cell = cellOf(d.lat, d.lon);
    const key = `${d.family}|${cell.id}`;
    let g = groups.get(key);
    if (g === undefined) groups.set(key, (g = { cell, family: d.family, members: [] }));
    g.members.push({ zone: d.zone, id: d.id });
  }
  return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, g]) => g);
}

/** The cells of one bin: per Family and cell, the devices the engine did not judge silent. */
export function cellsAt(
  input: BuildInput,
  runs: readonly ZoneRun[],
  groups: readonly Group[],
  i: number,
  bin: number,
): BeaconCell[] {
  const silent = new Map<string, ReadonlySet<string>>();
  input.zones.forEach((z, zi) => {
    const run = runs[zi];
    if (run === undefined) return;
    for (const d of z.descriptors) {
      const c = countAt(d, z, run, i, bin, input.settings);
      if (c !== null) silent.set(`${d.family}|${z.zone}`, c.silent);
    }
  });
  return groups.map((g) => {
    const zones = new Set(g.members.map((m) => m.zone));
    const lit = g.members.filter(
      (m) => silent.get(`${g.family}|${m.zone}`)?.has(m.id) !== true,
    ).length;
    return {
      cellId: g.cell.id,
      family: g.family,
      lat: g.cell.lat,
      lon: g.cell.lon,
      cellSizeKm: CELL_SIZE_KM,
      count: lit,
      zone: zones.size === 1 ? ([...zones][0] as string) : null,
    };
  });
}
