import type {
  DeviceEvent,
  DeviceRecord,
  HeartbeatReport,
  IrregularSeries,
  LevelSeries,
  LevelWitness,
  Population,
} from "@flatline/adapters";
import type { ToolError } from "./errors.ts";
import { tooManyBins } from "./errors.ts";

/** Length of one Bin in seconds. */
export const BIN_SECONDS = 300;
/** Bins in a full Window: 8 hours of 5-minute Bins. */
export const MAX_BINS = 96;
/** The Window opens five hours before the onset. */
export const WINDOW_BEFORE_ONSET_SECONDS = 5 * 3600;

/** Start of the Window (UTC epoch seconds) for an onset and a Week_Offset shift in seconds. */
export function windowStartFor(onsetUtc: number, shiftSeconds = 0): number {
  return onsetUtc - WINDOW_BEFORE_ONSET_SECONDS - shiftSeconds;
}

/** Which Bins of the full Window a caller asked for. */
export interface BinLayout {
  /** Start of Bin 0 of the full Window, UTC epoch seconds. */
  windowStartUtc: number;
  /** Index of the first returned Bin, 0-based. */
  firstBin: number;
  /** Number of returned Bins, 0 to 96. */
  count: number;
}

export interface BinStart {
  startUtc: number;
  startIso: string;
}

/** Count-based Bin of a device or heartbeat witness. */
export interface BinDevice extends BinStart {
  expected: number;
  reporting: number;
  silent: number;
}

/** Value-based Bin of a level witness. `null` means the source published nothing for the Bin. */
export interface BinLevel extends BinStart {
  value: number | null;
}

function isoOf(epochSeconds: number): string {
  return new Date(epochSeconds * 1000).toISOString();
}

/**
 * Lay out the Bins to return. At most 96 Bins fit in a Window.
 *
 * - `binCount` over 96 is rejected with `tooManyBins`.
 * - A slice that runs past the end of the Window is clamped to it, so the answer never holds
 *   more than `binCount` Bins and never more than 96.
 * - `firstBin` alone returns the rest of the Window; `binCount` alone starts at Bin 0.
 */
export function layoutBins(
  windowStartUtc: number,
  firstBin?: number,
  binCount?: number,
): BinLayout | ToolError {
  if (binCount !== undefined && binCount > MAX_BINS) return tooManyBins(binCount);
  const first = Math.min(Math.max(firstBin ?? 0, 0), MAX_BINS);
  const wanted = binCount ?? MAX_BINS;
  const count = Math.max(0, Math.min(wanted, MAX_BINS - first));
  return { windowStartUtc, firstBin: first, count };
}

export function isBinLayout(value: BinLayout | ToolError): value is BinLayout {
  return !("isError" in value);
}

function binStartOf(layout: BinLayout, binIndex: number): BinStart {
  const startUtc = layout.windowStartUtc + binIndex * BIN_SECONDS;
  return { startUtc, startIso: isoOf(startUtc) };
}

/** Bin index of a time inside the full Window, or -1 when it falls outside. */
function binIndexOf(layout: BinLayout, t: number): number {
  const offset = t - layout.windowStartUtc;
  if (!Number.isFinite(offset) || offset < 0) return -1;
  const index = Math.floor(offset / BIN_SECONDS);
  return index < MAX_BINS ? index : -1;
}

/** Whether a device zone belongs to a requested zone: the zone itself or one of its regions. */
function inZone(deviceZone: string, zone: string): boolean {
  return deviceZone === zone || deviceZone.startsWith(`${zone}-`);
}

function sliceOf<T>(all: readonly T[], layout: BinLayout): T[] {
  return all.slice(layout.firstBin, layout.firstBin + layout.count);
}

/**
 * Device witness (RIPE Atlas): `expected` is the number of connected devices of the zone in the
 * archive. A device is silent in a Bin when it disconnected inside the Bin or is still
 * disconnected at the start of it. State is tracked over the whole Window, from the first
 * event, so a device that disconnects several times is one silent device and a device that
 * reconnects stops counting from the next Bin. `silent` is not clamped to `expected`; the
 * source can log disconnections of probes that were not connected when the archive was read.
 */
export function reduceDevice(
  populations: readonly Population[],
  events: readonly DeviceEvent[],
  zone: string,
  layout: BinLayout,
): BinDevice[] {
  let expected = 0;
  for (const population of populations) {
    if (inZone(population.zone, zone)) expected += population.count;
  }

  const ordered = events.filter((event) => inZone(event.zone, zone)).sort((a, b) => a.t - b.t);
  const windowEnd = layout.windowStartUtc + MAX_BINS * BIN_SECONDS;

  const down = new Set<string>();
  let next = 0;
  // Events before the Window decide who is already down when it opens.
  while (next < ordered.length && (ordered[next] as DeviceEvent).t < layout.windowStartUtc) {
    const event = ordered[next] as DeviceEvent;
    if (event.kind === "down") down.add(event.deviceId);
    else down.delete(event.deviceId);
    next += 1;
  }

  const all: BinDevice[] = [];
  for (let i = 0; i < MAX_BINS; i += 1) {
    const start = binStartOf(layout, i);
    const end = start.startUtc + BIN_SECONDS;
    const silentInBin = new Set(down);
    while (next < ordered.length && (ordered[next] as DeviceEvent).t < Math.min(end, windowEnd)) {
      const event = ordered[next] as DeviceEvent;
      if (event.kind === "down") {
        down.add(event.deviceId);
        silentInBin.add(event.deviceId);
      } else {
        down.delete(event.deviceId);
      }
      next += 1;
    }
    const silent = silentInBin.size;
    all.push({ ...start, expected, reporting: Math.max(0, expected - silent), silent });
  }
  return sliceOf(all, layout);
}

/**
 * Heartbeat witness (Sensor.Community, WSPR). A device that only reports while alive has no
 * down event. In each Bin, `expected` is the number of devices of the zone seen reporting at
 * or before that Bin of the Window, `reporting` is how many of them reported inside it, and
 * `silent` is the rest. A device that reports many times in a Bin counts once, and a device
 * that never reports in the Window is not expected. Whether a device has missed its own usual
 * interval is judged by the engine, not here.
 */
export function reduceHeartbeat(
  devices: readonly DeviceRecord[],
  reports: readonly HeartbeatReport[],
  zone: string,
  layout: BinLayout,
): BinDevice[] {
  const zoneDevices = new Set<string>();
  for (const device of devices) {
    if (inZone(device.zone, zone)) zoneDevices.add(device.deviceId);
  }

  const firstSeen = new Map<string, number>();
  const reportingByBin: Set<string>[] = Array.from({ length: MAX_BINS }, () => new Set<string>());
  for (const report of reports) {
    if (!zoneDevices.has(report.deviceId)) continue;
    const index = binIndexOf(layout, report.t);
    if (index < 0) continue;
    const known = firstSeen.get(report.deviceId);
    if (known === undefined || index < known) firstSeen.set(report.deviceId, index);
    (reportingByBin[index] as Set<string>).add(report.deviceId);
  }

  const newByBin = new Array<number>(MAX_BINS).fill(0);
  for (const index of firstSeen.values()) newByBin[index] = (newByBin[index] ?? 0) + 1;

  const all: BinDevice[] = [];
  let expected = 0;
  for (let i = 0; i < MAX_BINS; i += 1) {
    expected += newByBin[i] ?? 0;
    const reporting = (reportingByBin[i] as Set<string>).size;
    all.push({ ...binStartOf(layout, i), expected, reporting, silent: expected - reporting });
  }
  return sliceOf(all, layout);
}

/** Names of the series of a level witness, in input order, without repeats. */
export function levelSignals(witness: LevelWitness): string[] {
  return [...new Set(witness.series.map((s) => s.signal))];
}

/**
 * The first name of `preferred` that the witness has, else its first series, else `undefined`.
 * The caller names the series; this module does not know the witnesses.
 */
export function pickLevelSignal(
  witness: LevelWitness,
  preferred: readonly string[],
): string | undefined {
  const names = levelSignals(witness);
  return preferred.find((name) => names.includes(name)) ?? names[0];
}

function pointsOf(series: LevelSeries | IrregularSeries): { t: number; value: number | null }[] {
  if (series.kind === "irregular") return series.points.map((p) => ({ t: p.t, value: p.value }));
  return series.values.map((value, i) => ({ t: series.from + i * series.step, value }));
}

/**
 * Level witness (IODA, RIPEstat, energy-charts, Red Eléctrica): one value per Bin for one
 * named series, the mean of the published points inside the Bin. Every Bin starts as `null`
 * and only gets a number when a published point falls inside it, so a missing value is never
 * read as zero and a coarse series (15 minutes) leaves the Bins between points empty.
 * A name the witness does not have gives all-`null` Bins.
 */
export function reduceLevel(witness: LevelWitness, signal: string, layout: BinLayout): BinLevel[] {
  const sums = new Array<number>(MAX_BINS).fill(0);
  const counts = new Array<number>(MAX_BINS).fill(0);

  for (const series of witness.series) {
    if (series.signal !== signal) continue;
    for (const point of pointsOf(series)) {
      if (point.value === null || !Number.isFinite(point.value)) continue;
      const index = binIndexOf(layout, point.t);
      if (index < 0) continue;
      sums[index] = (sums[index] ?? 0) + point.value;
      counts[index] = (counts[index] ?? 0) + 1;
    }
  }

  const all: BinLevel[] = [];
  for (let i = 0; i < MAX_BINS; i += 1) {
    const count = counts[i] ?? 0;
    all.push({ ...binStartOf(layout, i), value: count === 0 ? null : (sums[i] ?? 0) / count });
  }
  return sliceOf(all, layout);
}
