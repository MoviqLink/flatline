// Measures the Cadence_Floor of each heartbeat source from the committed fixtures and writes it,
// with the names of the files it came from, into the Detector settings (Requirement 37).
//   node scripts/measure-cadence.ts          writes packages/engine/src/settings/detector-settings.json
//   node scripts/measure-cadence.ts --stdout prints the measurements and writes nothing
// Inputs: fixtures/sensor-community/iberia/{sensors,reports}.json.gz,
//         fixtures/wspr/iberia/reports.json.gz, reference/events.json (the Iberian onset, read only).
// Method: for each device, the median gap between its distinct report times before the onset;
// the Cadence_Floor is the median over devices of those medians. A device with fewer gaps than
// `knownRhythmMinGaps` has no known rhythm and is left out, as in the detector.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { format, resolveConfig } from "prettier";
import { median } from "../packages/engine/src/stats/median.ts";

export const SETTINGS_PATH = "packages/engine/src/settings/detector-settings.json";
const EVENTS_PATH = "reference/events.json";
const EVENT_ID = "iberia";
const MEASURED_BY = "scripts/measure-cadence.ts";

export interface Report {
  readonly device: string;
  readonly t: number;
}

export interface Measurement {
  readonly source: string;
  /** Seconds. */
  readonly value: number;
  readonly devices: number;
  readonly measuredFrom: readonly string[];
}

/** The median over devices of each device's median gap, before `before`. Null with no device. */
export function cadenceFloor(
  reports: readonly Report[],
  before: number,
  minGaps: number,
): { readonly value: number; readonly devices: number } | null {
  const times = new Map<string, Set<number>>();
  for (const report of reports) {
    if (report.t >= before) continue;
    const set = times.get(report.device) ?? new Set<number>();
    set.add(report.t);
    times.set(report.device, set);
  }
  const medianGaps: number[] = [];
  for (const set of times.values()) {
    const sorted = [...set].sort((a, b) => a - b);
    const gaps = sorted.slice(1).map((t, i) => t - (sorted[i] as number));
    if (gaps.length < minGaps) continue;
    medianGaps.push(median(gaps) as number);
  }
  const value = median(medianGaps);
  return value === null ? null : { value, devices: medianGaps.length };
}

function readGzipJson(root: string, file: string): unknown {
  const path = join(root, file);
  if (!existsSync(path)) throw new Error(`missing fixture file: ${file}`);
  return JSON.parse(gunzipSync(readFileSync(path)).toString("utf8")) as unknown;
}

function iberianOnset(root: string): number {
  const events = JSON.parse(readFileSync(join(root, EVENTS_PATH), "utf8")) as {
    id: string;
    assumedOnsetUtc: string;
  }[];
  const event = events.find((e) => e.id === EVENT_ID);
  if (event === undefined) throw new Error(`no event ${EVENT_ID} in ${EVENTS_PATH}`);
  return Date.parse(event.assumedOnsetUtc) / 1000;
}

function minGapsOf(root: string): number {
  const file = JSON.parse(readFileSync(join(root, SETTINGS_PATH), "utf8")) as {
    settings: { knownRhythmMinGaps: { value: number } };
  };
  return file.settings.knownRhythmMinGaps.value;
}

const SENSORS = "fixtures/sensor-community/iberia/sensors.json.gz";
const SENSOR_REPORTS = "fixtures/sensor-community/iberia/reports.json.gz";
const WSPR_REPORTS = "fixtures/wspr/iberia/reports.json.gz";

/** One Cadence_Floor per heartbeat source, from the committed fixtures under `root`. */
export function measureCadenceFloors(root: string): readonly Measurement[] {
  const onset = iberianOnset(root);
  const minGaps = minGapsOf(root);
  const sensors = readGzipJson(root, SENSORS) as { sensor_id: number; location: number }[];
  const locationOf = new Map(sensors.map((s) => [s.sensor_id, s.location]));
  const sensorReports = readGzipJson(root, SENSOR_REPORTS) as {
    sensor_id: number;
    timestamp: number;
  }[];
  const wsprReports = readGzipJson(root, WSPR_REPORTS) as { rx: string; timestamp: number }[];

  // A Sensor.Community device is the location: several sensors share one box.
  const sensorDevices = sensorReports.map((r) => {
    const location = locationOf.get(r.sensor_id);
    return {
      device: location === undefined ? `sensor:${r.sensor_id}` : `location:${location}`,
      t: r.timestamp,
    };
  });
  const wsprDevices = wsprReports.map((r) => ({ device: r.rx, t: r.timestamp }));

  const measurements: Measurement[] = [];
  const sources = [
    { source: "sensor-community", reports: sensorDevices, files: [SENSORS, SENSOR_REPORTS] },
    { source: "wspr", reports: wsprDevices, files: [WSPR_REPORTS] },
  ];
  for (const { source, reports, files } of sources) {
    const floor = cadenceFloor(reports, onset, minGaps);
    if (floor === null) throw new Error(`no device of ${source} has a known rhythm`);
    measurements.push({
      source,
      value: floor.value,
      devices: floor.devices,
      measuredFrom: [...files, EVENTS_PATH],
    });
  }
  return measurements;
}

/** The settings JSON text with the measured floors written in. Prettier formats it. */
export async function withMeasurements(
  root: string,
  measurements: readonly Measurement[],
): Promise<string> {
  const path = join(root, SETTINGS_PATH);
  const file = JSON.parse(readFileSync(path, "utf8")) as {
    settings: Record<string, Record<string, unknown>>;
  };
  for (const m of measurements) {
    file.settings[`cadenceFloor.${m.source}`] = {
      value: m.value,
      kind: "measured",
      measuredFrom: [...m.measuredFrom],
      measuredBy: MEASURED_BY,
    };
  }
  const options = (await resolveConfig(path)) ?? {};
  return format(JSON.stringify(file, null, 2), { ...options, filepath: path });
}

if (import.meta.main) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const measurements = measureCadenceFloors(root);
  for (const m of measurements) {
    console.log(`${m.source}: ${String(m.value)} s over ${String(m.devices)} devices`);
  }
  if (!process.argv.includes("--stdout")) {
    writeFileSync(join(root, SETTINGS_PATH), await withMeasurements(root, measurements));
    console.log(`wrote ${SETTINGS_PATH}`);
  }
}
