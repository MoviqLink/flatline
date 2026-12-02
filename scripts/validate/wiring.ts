// Wiring: adapter output -> the engine's input types -> the Reference_Statistics.
// This is the only module that imports both `@flatline/adapters` and `@flatline/engine`. It reads
// fixtures through the `FixtureFs` it is given, and it writes nothing.
import {
  parseConnections,
  parseCountryRoutingStats,
  parseDemand,
  parseFrequency,
  parsePublicPower,
  parseProbeArchive,
  parseSensorArchive,
  parseWsprArchive,
} from "@flatline/adapters";
import type {
  AdapterFailure,
  HeartbeatWitness,
  LevelSeries,
  LevelWitness,
} from "@flatline/adapters";
import {
  ENERGY_CHARTS_SERIES,
  controlStatistic,
  earlierWeeksSummary,
  earlierWeekZones,
  flattenEnergyCharts,
  flattenHeartbeat,
  flattenRedElectrica,
  frequencyStatistic,
  gridStatistic,
  heartbeatStatistic,
  observatoryStatistic,
  probeStatistic,
  routingStatistic,
  settingsTable,
} from "@flatline/engine";
import type {
  ControlQuantiles,
  DownEvent,
  EarlierWeekZone,
  EarlierWeeksSummary,
  FlatStatistic,
  GridPoint,
  GridStatistic,
  HeartbeatStatistic,
  SettingsTableRow,
  ZoneProbeFigures,
} from "@flatline/engine";
import type { FixtureFile, FixtureFs, WeekOffset } from "./fixture-discovery.ts";
import { readCountrySignals } from "./ioda-controls.ts";

export type { EarlierWeekZone, EarlierWeeksSummary, FlatStatistic };

/** What loading one fixture gave. "not_run" names the absent files; an adapter error names the file. */
export type Loaded<T> =
  | { readonly kind: "ok"; readonly value: T }
  | { readonly kind: "not_run"; readonly files: readonly string[] }
  | { readonly kind: "adapter_error"; readonly file: string; readonly message: string };

const ok = <T>(value: T): Loaded<T> => ({ kind: "ok", value });

export const epoch = (iso: string): number => Date.parse(iso) / 1000;
export const isoUtc = (t: number): string => new Date(t * 1000).toISOString().replace(".000Z", "Z");

type Failure = Extract<Loaded<never>, { kind: "adapter_error" }>;
type Blocked = Failure | Extract<Loaded<never>, { kind: "not_run" }>;

/**
 * Reads every file, in order. An absent file gives "not_run" naming all the absent ones; a file
 * that is present but cannot be read gives an adapter error naming it. Never throws.
 */
function readAll(
  fs: FixtureFs,
  files: readonly FixtureFile[],
): Blocked | { readonly kind: "ok"; readonly values: unknown[] } {
  const missing = files.filter((f) => !f.present).map((f) => f.path);
  if (missing.length > 0) return { kind: "not_run", files: missing };
  const values: unknown[] = [];
  for (const f of files) {
    try {
      values.push(fs.readJson(f.path));
    } catch (error) {
      const message = error instanceof Error ? error.message : "unreadable";
      return { kind: "adapter_error", file: f.path, message };
    }
  }
  return { kind: "ok", values };
}

function failed(result: AdapterFailure, file: string): Failure {
  return {
    kind: "adapter_error",
    file,
    message: `${result.error.code}: ${result.error.message}`,
  };
}

// ---------------------------------------------------------------------------------------------
// RIPE Atlas: probe statistic, controls and earlier weeks
// ---------------------------------------------------------------------------------------------

export interface ZoneProbeInputs {
  readonly probesConnected: number;
  readonly downEvents: readonly DownEvent[];
}
export type ProbeZones = ReadonlyMap<string, ZoneProbeInputs>;

/**
 * METHOD.md steps 1 to 3 through the adapter: Connected probes per country, and the disconnect
 * records of probes that have a country. The adapter ignores probes without a country.
 */
export function loadProbeZones(
  fs: FixtureFs,
  connections: FixtureFile,
  probes: FixtureFile,
): Loaded<ProbeZones> {
  const got = readAll(fs, [probes, connections]);
  if (got.kind !== "ok") return got;
  const [probesJson, connectionsJson] = got.values;
  const archive = parseProbeArchive(probesJson);
  if (!archive.ok) return failed(archive, probes.path);
  const log = parseConnections(connectionsJson, archive.witness);
  if (!log.ok) return failed(log, connections.path);

  const zones = new Map<string, { probesConnected: number; downEvents: DownEvent[] }>();
  const zone = (cc: string): { probesConnected: number; downEvents: DownEvent[] } => {
    let z = zones.get(cc);
    if (z === undefined) zones.set(cc, (z = { probesConnected: 0, downEvents: [] }));
    return z;
  };
  for (const p of archive.witness.populations) zone(p.zone).probesConnected = p.count;
  for (const e of log.witness.events) {
    if (e.kind !== "down") continue;
    zone(e.zone).downEvents.push({
      deviceId: e.deviceId,
      t: e.t,
      asn: e.network === null ? null : String(e.network),
    });
  }
  return ok(zones);
}

export interface ProbeFigures {
  readonly probesConnected: number;
  readonly peakDisconnected20min: number;
  readonly peakShare: number | null;
  readonly operatorsInPeak: number;
  readonly baselineMedian20min: number;
  readonly peakWindowStartUtc: string;
}

const NO_ZONE: ZoneProbeInputs = { probesConnected: 0, downEvents: [] };

/** A zone with no probe in the archive has `probesConnected` 0 and a null share, never a guess. */
export function probeFigures(zones: ProbeZones, cc: string, onset: number): ProbeFigures {
  const inputs = zones.get(cc) ?? NO_ZONE;
  const s = probeStatistic(inputs.downEvents, inputs.probesConnected, onset);
  return {
    probesConnected: inputs.probesConnected,
    peakDisconnected20min: s.peakDisconnected20min,
    peakShare: s.peakShare,
    operatorsInPeak: s.operatorsInPeak,
    baselineMedian20min: s.baselineMedian20min,
    peakWindowStartUtc: isoUtc(s.peakWindowStartUtc),
  };
}

// ---------------------------------------------------------------------------------------------
// Observatory (IODA) and routing (RIPEstat)
// ---------------------------------------------------------------------------------------------

/**
 * `min(post) / median(pre)` per datasource for one country of one IODA file, `onset` already
 * shifted by the caller for an earlier week. A datasource with no ratio is left out: missing is
 * never zero. The country is chosen by `entityCode` (`ioda-controls.ts`).
 */
export function loadIodaRatios(
  fs: FixtureFs,
  file: FixtureFile,
  cc: string,
  onset: number,
): Loaded<Readonly<Record<string, number>>> {
  const got = readAll(fs, [file]);
  if (got.kind !== "ok") return got;
  const signals = readCountrySignals(got.values[0], cc);
  if (signals.status === "error") return failed(signals.result, file.path);
  if (signals.status === "missing") return ok({});
  const series = signals.witness.series.flatMap((s) =>
    s.kind === "regular"
      ? [{ datasource: s.signal, from: s.from, step: s.step, values: s.values }]
      : [],
  );
  const ratios: Record<string, number> = {};
  for (const r of observatoryStatistic(series, onset)) {
    if (r.ratio !== null) ratios[r.datasource] = r.ratio;
  }
  return ok(ratios);
}

export interface RoutingFigures {
  readonly v4Prefixes: number | null;
  readonly originNetworks: number | null;
}

function irregularPoints(witness: LevelWitness, signal: string): { t: number; v: number | null }[] {
  for (const s of witness.series) {
    if (s.kind === "irregular" && s.signal === signal) {
      return s.points.map((p) => ({ t: p.t, v: p.value }));
    }
  }
  return [];
}

export function loadRouting(
  fs: FixtureFs,
  file: FixtureFile,
  cc: string,
  onset: number,
): Loaded<RoutingFigures> {
  const got = readAll(fs, [file]);
  if (got.kind !== "ok") return got;
  const parsed = parseCountryRoutingStats(got.values[0], cc);
  if (!parsed.ok) return failed(parsed, file.path);
  return ok(
    routingStatistic(
      irregularPoints(parsed.witness, "v4_prefixes_ris"),
      irregularPoints(parsed.witness, "asns_ris"),
      onset,
    ),
  );
}

// ---------------------------------------------------------------------------------------------
// Heartbeat witnesses (Sensor.Community, WSPR)
// ---------------------------------------------------------------------------------------------

/** Per zone: devices of the zone, and the reports of those devices only. */
function heartbeatByZone(
  witness: HeartbeatWitness,
  onset: number,
): Map<string, HeartbeatStatistic> {
  const zoneOf = new Map<string, string>();
  const devices = new Map<string, number>();
  for (const d of witness.devices) {
    zoneOf.set(d.deviceId, d.zone);
    devices.set(d.zone, (devices.get(d.zone) ?? 0) + 1);
  }
  const reports = new Map<string, { deviceId: string; t: number }[]>();
  for (const r of witness.reports) {
    const zone = zoneOf.get(r.deviceId);
    if (zone === undefined) continue;
    const list = reports.get(zone) ?? [];
    list.push({ deviceId: r.deviceId, t: r.t });
    reports.set(zone, list);
  }
  const out = new Map<string, HeartbeatStatistic>();
  for (const [zone, count] of devices) {
    out.set(zone, heartbeatStatistic(reports.get(zone) ?? [], count, onset));
  }
  return out;
}

/** `first` is the device archive (sensors or receivers) and `second` the reports. */
export function loadHeartbeat(
  fs: FixtureFs,
  witness: "sensorCommunity" | "wspr",
  first: FixtureFile,
  second: FixtureFile,
  onset: number,
): Loaded<FlatStatistic[]> {
  const got = readAll(fs, [first, second]);
  if (got.kind !== "ok") return got;
  const [a, b] = got.values;
  const parsed = witness === "wspr" ? parseWsprArchive(a, b) : parseSensorArchive(a, b);
  if (!parsed.ok) return failed(parsed, first.path);
  return ok(flattenHeartbeat(witness, heartbeatByZone(parsed.witness, onset)));
}

// ---------------------------------------------------------------------------------------------
// Grid witnesses (energy-charts, Red Eléctrica)
// ---------------------------------------------------------------------------------------------

function gridPoints(series: LevelWitness["series"][number]): GridPoint[] {
  if (series.kind === "irregular") return series.points.map((p) => ({ t: p.t, v: p.value }));
  const regular: LevelSeries = series;
  return regular.values.map((v, i) => ({ t: regular.from + i * regular.step, v }));
}

export interface EnergyChartsFigures {
  readonly series: Loaded<FlatStatistic[]>;
  readonly frequency: Loaded<FlatStatistic[]>;
}

/**
 * The five named series of one zone, by `name`, and the frequency file of the Event. The two
 * parts are loaded apart, so an absent `frequency.json` does not hide the series.
 */
export function loadEnergyCharts(
  fs: FixtureFs,
  power: FixtureFile,
  frequencyFile: FixtureFile,
  zone: string,
  onset: number,
): EnergyChartsFigures {
  const byName = new Map<string, GridStatistic>();
  const gotPower = readAll(fs, [power]);
  let series: Loaded<null> = { kind: "ok", value: null };
  if (gotPower.kind !== "ok") series = gotPower;
  else {
    const parsed = parsePublicPower(gotPower.values[0], zone);
    if (!parsed.ok) series = failed(parsed, power.path);
    else {
      for (const name of ENERGY_CHARTS_SERIES) {
        const found = parsed.witness.series.find((s) => s.signal === name);
        if (found !== undefined) byName.set(name, gridStatistic(gridPoints(found), onset));
      }
    }
  }
  let frequency: Loaded<ReturnType<typeof frequencyStatistic>>;
  const gotFrequency = readAll(fs, [frequencyFile]);
  if (gotFrequency.kind !== "ok") frequency = gotFrequency;
  else {
    const parsed = parseFrequency(gotFrequency.values[0], zone);
    if (!parsed.ok) frequency = failed(parsed, frequencyFile.path);
    else {
      const s = parsed.witness.series[0];
      frequency = ok(s === undefined ? null : frequencyStatistic(gridPoints(s), onset));
    }
  }
  const flat = flattenEnergyCharts(zone, byName, frequency.kind === "ok" ? frequency.value : null);
  const isFrequency = (f: FlatStatistic): boolean => f.name.includes(".energyCharts.frequency.");
  return {
    series: series.kind === "ok" ? ok(flat.filter((f) => !isFrequency(f))) : series,
    frequency: frequency.kind === "ok" ? ok(flat.filter(isFrequency)) : frequency,
  };
}

export interface RedElectricaFigures {
  readonly figures: FlatStatistic[];
  /** The source's own `lastUpdate`, unaltered. */
  readonly lastUpdate: string;
}

export function loadRedElectrica(
  fs: FixtureFs,
  file: FixtureFile,
  zone: string,
  onset: number,
): Loaded<RedElectricaFigures> {
  const got = readAll(fs, [file]);
  if (got.kind !== "ok") return got;
  const parsed = parseDemand(got.values[0], zone);
  if (!parsed.ok) return failed(parsed, file.path);
  const real = parsed.witness.series.find((s) => s.signal === "real");
  const stat = gridStatistic(real === undefined ? [] : gridPoints(real), onset);
  return ok({
    figures: flattenRedElectrica(zone, stat),
    lastUpdate: parsed.witness.lastUpdate,
  });
}

// ---------------------------------------------------------------------------------------------
// Control zones (Requirement 7) and earlier-week controls (Requirement 38)
// ---------------------------------------------------------------------------------------------

export interface EventProbeZones {
  readonly event: string;
  readonly onset: number;
  /** The Affected_Zones of the Event, from `reference/events.json`. */
  readonly countries: readonly string[];
  readonly zones: ProbeZones;
}

export interface ControlFigures {
  readonly windows: number;
  readonly zoneHours: number;
  readonly quantiles: ControlQuantiles | null;
  readonly settings: readonly SettingsTableRow[];
}

const MIN_CONNECTED = 10;
const ZONE_HOURS = 8;

function figuresOf(cc: string, zone: ZoneProbeInputs, onset: number): ZoneProbeFigures {
  const p = probeStatistic(zone.downEvents, zone.probesConnected, onset);
  return {
    cc,
    probesConnected: zone.probesConnected,
    peakShare: p.peakShare,
    peakDisconnected20min: p.peakDisconnected20min,
    operatorsInPeak: p.operatorsInPeak,
  };
}

/**
 * Requirement 7: a Control_Zone is a country not listed for the Event with at least 10 Connected
 * probes. The `detected` lists are over the Affected_Zones of all Events together.
 */
export function controlFigures(events: readonly EventProbeZones[]): ControlFigures {
  const controls: ZoneProbeFigures[] = [];
  const affected: ZoneProbeFigures[] = [];
  for (const e of events) {
    const listed = new Set(e.countries);
    for (const [cc, zone] of e.zones) {
      const isAffected = listed.has(cc);
      if (!isAffected && zone.probesConnected < MIN_CONNECTED) continue;
      (isAffected ? affected : controls).push(figuresOf(cc, zone, e.onset));
    }
  }
  const shares = controls.flatMap((z) => (z.peakShare === null ? [] : [z.peakShare]));
  return {
    windows: controls.length,
    zoneHours: controls.length * ZONE_HOURS,
    quantiles: controlStatistic(shares),
    settings: settingsTable(affected, controls),
  };
}

export interface EarlierWeekInputs {
  readonly event: string;
  readonly week: WeekOffset;
  readonly onset: number;
  readonly countries: readonly string[];
  readonly zones: ProbeZones;
}

/**
 * Per Event and K: every country with at least 10 Connected probes in the probe archive of that
 * day, the Event's own Affected_Zones included, each marked with `affectedInEvent`.
 */
export function earlierWeekFigures(
  inputs: readonly EarlierWeekInputs[],
  eventOrder: readonly string[],
): EarlierWeeksSummary {
  const zones: EarlierWeekZone[] = [];
  for (const w of inputs) {
    const listed = new Set(w.countries);
    const list = [...w.zones].map(([cc, z]) => ({
      cc,
      probesConnected: z.probesConnected,
      downEvents: z.downEvents,
      affectedInEvent: listed.has(cc),
    }));
    zones.push(...earlierWeekZones(w.event, w.week, w.onset, list));
  }
  return earlierWeeksSummary(zones, eventOrder);
}
