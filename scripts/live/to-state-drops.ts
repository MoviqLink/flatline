// The `drops` of a zone: how often its internet probes went silent and reported again during the
// window, from the device observations the detector reads. A probe goes silent when its power or
// its internet line is cut, or when it stops reaching RIPE Atlas: one drop says little; several at
// the same time and place are a local sign. Counts only, never the name of a probe. Pure.
import type { Fact, StateFile, ZoneDrops } from "@flatline/catalog-types";
import { cellOf } from "../build-catalog/cells.ts";
import type { BuildInput, DevicePosition } from "../build-catalog/types.ts";

export const DROP_FAMILY = "ripe-atlas-probes";
const SOURCE_ID = "ripe-atlas";
/** A drop is short when the probe reports again within this many bins (thirty minutes). */
export const SHORT_BINS = 6;
/** Bins in one bar of `perHour`. */
export const HOUR_BINS = 12;
/** An area is listed only where this many probes or more are registered, so that it never points at one. */
export const MIN_AREA_DEVICES = 5;
export const MAX_AREAS = 12;

type ZoneInput = BuildInput["zones"][number];

/** Per bin: the probes expected and the silent ones; null where the zone has no observation. */
function binsOf(z: ZoneInput): ({ n: number; silent: ReadonlySet<string> } | null)[] {
  return z.observations.map((list) => {
    const o = list.find((x) => x.kind === "device" && x.family === DROP_FAMILY);
    return o?.kind === "device" ? { n: o.n, silent: new Set(o.silentDeviceIds) } : null;
  });
}

/** The areas of about 100 km of the zone with a drop, the most drops first. */
function areasOf(
  zone: string,
  devices: readonly DevicePosition[],
  dropsById: ReadonlyMap<string, number>,
): ZoneDrops["areas"] {
  const cells = new Map<string, { lat: number; lon: number; devices: number; drops: number }>();
  for (const d of devices) {
    if (d.zone !== zone || d.family !== DROP_FAMILY) continue;
    if (!Number.isFinite(d.lat) || !Number.isFinite(d.lon)) continue;
    const c = cellOf(d.lat, d.lon);
    const cell = cells.get(c.id) ?? { lat: c.lat, lon: c.lon, devices: 0, drops: 0 };
    cell.devices += 1;
    cell.drops += dropsById.get(d.id) ?? 0;
    cells.set(c.id, cell);
  }
  return [...cells.values()]
    .filter((c) => c.devices >= MIN_AREA_DEVICES && c.drops > 0)
    .sort((a, b) => b.drops - a.drops || a.lat - b.lat || a.lon - b.lon)
    .slice(0, MAX_AREAS)
    .map(({ lat, lon, drops }) => ({ lat, lon, drops }));
}

/**
 * The drops of one zone over the bins of the window, or null when it has no probe observation.
 * A drop begins at a bin where a probe is silent after a bin where it reported; it is short when
 * the probe reports again within `SHORT_BINS`. Two bins are compared only when both were observed.
 */
export function dropsOf(
  z: ZoneInput,
  devices: readonly DevicePosition[],
  bins: readonly number[],
  now: number,
): ZoneDrops | null {
  const seen = binsOf(z);
  if (seen.every((b) => b === null)) return null;
  const began = seen.map(() => 0);
  const open = new Map<string, number>();
  const dropsById = new Map<string, number>();
  let short = 0;
  let expected = 0;
  let silent = 0;
  seen.forEach((cur, i) => {
    if (cur === null) return;
    expected += cur.n;
    silent += cur.silent.size;
    const prev = i > 0 ? seen[i - 1] : null;
    if (prev === null || prev === undefined) return;
    for (const id of cur.silent) {
      if (prev.silent.has(id)) continue;
      began[i] = (began[i] as number) + 1;
      open.set(id, i);
      dropsById.set(id, (dropsById.get(id) ?? 0) + 1);
    }
    for (const id of prev.silent) {
      const from = open.get(id);
      if (cur.silent.has(id) || from === undefined) continue;
      if (i - from <= SHORT_BINS) short += 1;
      open.delete(id);
    }
  });
  const at = bins[bins.length - 1] ?? 0;
  const fact = (value: number, unit: Fact["unit"]): Fact => ({
    value,
    unit,
    sourceId: [SOURCE_ID],
    observedAt: at,
    retrievedAt: now,
    certainty: "measured",
  });
  const total = began.reduce((s, v) => s + v, 0);
  const most = Math.max(0, ...began);
  const perHour: number[] = [];
  for (let i = 0; i < began.length; i += HOUR_BINS)
    perHour.push(began.slice(i, i + HOUR_BINS).reduce((s, v) => s + v, 0));
  return {
    drops: fact(total, "count"),
    short: fact(short, "count"),
    connected: fact(expected === 0 ? 1 : Math.round((1 - silent / expected) * 1e4) / 1e4, "share"),
    perHour,
    peak: most === 0 ? null : { bin: bins[began.indexOf(most)] ?? at, count: most },
    areas: areasOf(z.zone, devices, dropsById),
  };
}

/** The drops of every zone that has probe observations. */
export function dropsByZone(
  input: BuildInput,
  bins: readonly number[],
  now: number,
): NonNullable<StateFile["drops"]> {
  const out: Record<string, ZoneDrops> = {};
  for (const z of input.zones) {
    const d = dropsOf(z, input.devices, bins, now);
    if (d !== null) out[z.zone] = d;
  }
  return out;
}
