// Loads the fixtures of one Event and week into the per-zone data the detector reads. It reads
// through the `FixtureFs` it is given and returns what is absent by name, so that a missing file
// is "not run" and never a silent zero. Payloads of IODA and RIPEstat live in memory for the run
// and are never written anywhere (data-truth.md, third-party rule 2).
import {
  parseConnections,
  parseCountryRoutingStats,
  parseDemand,
  parseFrequency,
  parseProbeArchive,
  parsePublicPower,
  parseSensorArchive,
  parseWsprArchive,
} from "@flatline/adapters";
import type { HeartbeatWitness, LevelSeries, LevelWitness } from "@flatline/adapters";
import type { AtlasEvent, TimedValue } from "./detector-bins.ts";
import type { EventFixtures, FixtureFs, FixtureFile } from "./fixture-discovery.ts";
import { readCountrySignals } from "./ioda-controls.ts";

export type Week = 0 | 1 | 2 | 3;

export interface AtlasZone {
  /** Probes with status Connected in the archive of the day (METHOD.md `probesConnected`). */
  readonly probes: number;
  readonly events: readonly AtlasEvent[];
}

export interface HeartbeatZone {
  readonly devices: ReadonlySet<string>;
  readonly reports: readonly { readonly t: number; readonly deviceId: string }[];
}

/** Everything the detector may read for one zone in one window. */
export interface ZoneData {
  readonly atlas: AtlasZone | null;
  /** IODA series by signal name. */
  readonly ioda: ReadonlyMap<string, readonly TimedValue[]> | null;
  readonly routing: {
    readonly source: "ripestat" | "ioda";
    readonly points: readonly TimedValue[];
  } | null;
  readonly sensors: HeartbeatZone | null;
  readonly wspr: HeartbeatZone | null;
  /** Demand series by signal name (`Load`, `real`). */
  readonly demand: ReadonlyMap<string, readonly TimedValue[]> | null;
  /** The operator `Load` was read from, where the file names one; energy-charts where it names none. */
  readonly loadSource?: "rte" | "elexon";
  readonly frequency: readonly TimedValue[] | null;
}

export interface WindowSources {
  readonly event: string;
  readonly week: Week;
  /** Zones that have atlas data, with at least one connected probe. */
  readonly atlasZones: ReadonlyMap<string, AtlasZone>;
  /** Names of the files that were absent or unreadable; empty when the window is complete. */
  readonly missing: readonly string[];
  readonly data: (zone: string) => ZoneData;
}

function present(fs: FixtureFs, f: FixtureFile): unknown {
  return f.present ? fs.readJson(f.path) : undefined;
}

const points = (s: LevelSeries | LevelWitness["series"][number]): TimedValue[] =>
  s.kind === "irregular"
    ? s.points.map((p) => ({ t: p.t, v: p.value }))
    : s.values.map((v, i) => ({ t: s.from + i * s.step, v }));

function bySignal(w: LevelWitness): Map<string, TimedValue[]> {
  const out = new Map<string, TimedValue[]>();
  for (const s of w.series) out.set(s.signal, [...(out.get(s.signal) ?? []), ...points(s)]);
  return out;
}

/** Probes of the archive of connected probes by zone, and their up and down events. */
export function loadAtlas(
  fs: FixtureFs,
  connections: FixtureFile,
  probes: FixtureFile,
): Map<string, AtlasZone> | string[] {
  const absent = [connections, probes].filter((f) => !f.present).map((f) => f.path);
  if (absent.length > 0) return absent;
  const archive = parseProbeArchive(present(fs, probes));
  if (!archive.ok) return [probes.path];
  const log = parseConnections(present(fs, connections), archive.witness);
  if (!log.ok) return [connections.path];
  const zones = new Map<string, { probes: number; events: AtlasEvent[] }>();
  const zone = (z: string): { probes: number; events: AtlasEvent[] } => {
    let v = zones.get(z);
    if (v === undefined) zones.set(z, (v = { probes: 0, events: [] }));
    return v;
  };
  for (const p of archive.witness.populations) zone(p.zone).probes = p.count;
  for (const e of log.witness.events)
    zone(e.zone).events.push({ t: e.t, deviceId: e.deviceId, kind: e.kind });
  return zones;
}

function heartbeatByZone(w: HeartbeatWitness): Map<string, HeartbeatZone> {
  // The zone of a device is its region when it has one, else its country (METHOD.md), so a
  // region of another grid (ES-IB, ES-CN) is not counted in the country.
  const zoneOf = new Map(w.devices.map((d) => [d.deviceId, d.zone]));
  const out = new Map<
    string,
    { devices: Set<string>; reports: { t: number; deviceId: string }[] }
  >();
  const get = (z: string): { devices: Set<string>; reports: { t: number; deviceId: string }[] } => {
    let v = out.get(z);
    if (v === undefined) out.set(z, (v = { devices: new Set(), reports: [] }));
    return v;
  };
  for (const [id, z] of zoneOf) get(z).devices.add(id);
  for (const r of w.reports) {
    const z = zoneOf.get(r.deviceId);
    if (z !== undefined) get(z).reports.push({ t: r.t, deviceId: r.deviceId });
  }
  return out;
}

function heartbeat(
  fs: FixtureFs,
  kind: "sensor" | "wspr",
  a: FixtureFile,
  b: FixtureFile,
): Map<string, HeartbeatZone> {
  if (!a.present || !b.present) return new Map();
  const left = present(fs, a);
  const right = present(fs, b);
  const parsed = kind === "wspr" ? parseWsprArchive(left, right) : parseSensorArchive(left, right);
  return parsed.ok ? heartbeatByZone(parsed.witness) : new Map();
}

function ripestatFor(fs: FixtureFs, ev: EventFixtures, zone: string): TimedValue[] | null {
  const f = ev.ripestat.find((r) => r.country === zone)?.file;
  if (f === undefined || !f.present) return null;
  const parsed = parseCountryRoutingStats(present(fs, f), zone);
  return parsed.ok ? (bySignal(parsed.witness).get("v4_prefixes_ris") ?? null) : null;
}

function gridSeries(
  fs: FixtureFs,
  ev: EventFixtures,
  zone: string,
): Map<string, readonly TimedValue[]> | null {
  const out = new Map<string, readonly TimedValue[]>();
  const power = ev.grid.publicPower.find((p) => p.zone === zone)?.file;
  if (power?.present === true) {
    const p = parsePublicPower(present(fs, power), zone);
    const load = p.ok ? bySignal(p.witness).get("Load") : undefined;
    if (load !== undefined) out.set("Load", load);
  }
  if (ev.grid.demand?.present === true && zone === "ES") {
    const d = parseDemand(present(fs, ev.grid.demand), zone);
    const real = d.ok ? bySignal(d.witness).get("real") : undefined;
    if (real !== undefined) out.set("real", real);
  }
  return out.size === 0 ? null : out;
}

/** The operator a zone's file of generation and load names, if it names one. */
function loadSourceOf(
  fs: FixtureFs,
  ev: EventFixtures,
  zone: string,
): "rte" | "elexon" | undefined {
  const power = ev.grid.publicPower.find((p) => p.zone === zone)?.file;
  if (power?.present !== true) return undefined;
  const named = (present(fs, power) as { operator?: unknown } | null)?.operator;
  return named === "rte" || named === "elexon" ? named : undefined;
}

function frequencyFor(fs: FixtureFs, ev: EventFixtures, zone: string): TimedValue[] | null {
  const f = ev.grid.frequency;
  if (f === null || !f.present) return null;
  const parsed = parseFrequency(present(fs, f), zone);
  const series = parsed.ok ? parsed.witness.series[0] : undefined;
  return series === undefined ? null : points(series);
}

/** The atlas zones of an Event and week, with their files; not the detector, which is later. */
export function loadWindow(fs: FixtureFs, ev: EventFixtures, week: Week): WindowSources {
  const atlasFiles = week === 0 ? ev.ripeAtlas : ev.ripeAtlasEarlier.find((e) => e.week === week);
  const missing: string[] = [];
  let atlasZones = new Map<string, AtlasZone>();
  if (atlasFiles === undefined) missing.push(`${ev.event}/week ${String(week)}`);
  else {
    const got = loadAtlas(fs, atlasFiles.connections, atlasFiles.probes);
    if (Array.isArray(got)) missing.push(...got);
    else atlasZones = got as Map<string, AtlasZone>;
  }
  const iodaFile = (zone: string): FixtureFile | undefined => {
    const own = ev.ioda.find((i) => i.country === zone);
    if (own !== undefined)
      return week === 0 ? own.window : own.earlier.find((e) => e.week === week)?.file;
    return undefined;
  };
  const controls = ev.iodaControls.find((c) => c.week === week)?.file;
  const raw = new Map<string, unknown>();
  const read = (f: FixtureFile | undefined): unknown => {
    if (f === undefined || !f.present) return undefined;
    if (!raw.has(f.path)) raw.set(f.path, fs.readJson(f.path));
    return raw.get(f.path);
  };
  const sensors =
    week === 0
      ? heartbeat(fs, "sensor", ev.sensorCommunity.sensors, ev.sensorCommunity.reports)
      : new Map<string, HeartbeatZone>();
  const wspr =
    week === 0
      ? heartbeat(fs, "wspr", ev.wspr.receivers, ev.wspr.reports)
      : new Map<string, HeartbeatZone>();
  const data = (zone: string): ZoneData => {
    const own = read(iodaFile(zone));
    const response = own ?? read(controls);
    const signals = response === undefined ? null : readCountrySignals(response, zone);
    const ioda = signals?.status === "present" ? bySignal(signals.witness) : null;
    const stat = week === 0 ? ripestatFor(fs, ev, zone) : null;
    const bgp = ioda?.get("bgp");
    const routing =
      stat !== null
        ? { source: "ripestat" as const, points: stat }
        : bgp === undefined
          ? null
          : { source: "ioda" as const, points: bgp };
    const operator = loadSourceOf(fs, ev, zone);
    return {
      atlas: atlasZones.get(zone) ?? null,
      ioda,
      routing,
      sensors: sensors.get(zone) ?? null,
      wspr: wspr.get(zone) ?? null,
      demand: week === 0 ? gridSeries(fs, ev, zone) : null,
      ...(week === 0 && operator !== undefined ? { loadSource: operator } : {}),
      frequency: week === 0 ? frequencyFor(fs, ev, zone) : null,
    };
  };
  return { event: ev.event, week, atlasZones, missing, data };
}
