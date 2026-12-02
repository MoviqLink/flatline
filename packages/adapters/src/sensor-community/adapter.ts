// Sensor.Community adapter. Pure: no network, no clock, no file system.
// Turns the reduced archive (sensors list and reports list) into a heartbeat
// witness: one device per location, one report per report row. Never throws.
// `sensor_type` and every measured value are ignored.

import { createSkipCounter, readInput, sourceError, unexpectedShape } from "../result.js";
import type {
  AdapterContext,
  AdapterResult,
  DeviceRecord,
  HeartbeatReport,
  HeartbeatWitness,
  Zone,
} from "../types.js";
import {
  isCountryCode,
  isLiveReading,
  isRegionZone,
  isSensorRecord,
  isSensorReport,
  type SensorRecord,
} from "./guards.js";

/** Code-unit order comparison, independent of locale. */
function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Outcome of the zone rules for one sensor. */
type ZoneOutcome = { zone: Zone } | { reason: "bad_zone" | "no_zone" };

/** Zone_Of_Device: a valid region, otherwise the upper-cased country. */
function zoneOfSensor(sensor: SensorRecord): ZoneOutcome {
  const region = sensor.region;
  if (region !== undefined && region !== null) {
    return isRegionZone(region) ? { zone: region } : { reason: "bad_zone" };
  }
  const country = typeof sensor.country === "string" ? sensor.country.toUpperCase() : null;
  return isCountryCode(country) ? { zone: country } : { reason: "no_zone" };
}

const LIVE_TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z?$/;

/** Reads a live `timestamp` as UTC epoch seconds, or null when it is not a valid date-time. */
function parseLiveTimestamp(text: string): number | null {
  try {
    const m = LIVE_TIMESTAMP.exec(text.trim());
    if (m === null) return null;
    const [year, month, day, hour, minute, second] = m.slice(1, 7).map(Number) as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const ms = Date.UTC(year, month - 1, day, hour, minute, second);
    if (!Number.isFinite(ms)) return null;
    // Reject overflowing fields such as month 13 or day 31 of a short month.
    const d = new Date(ms);
    if (
      d.getUTCFullYear() !== year ||
      d.getUTCMonth() !== month - 1 ||
      d.getUTCDate() !== day ||
      d.getUTCHours() !== hour ||
      d.getUTCMinutes() !== minute ||
      d.getUTCSeconds() !== second
    ) {
      return null;
    }
    return Math.floor(ms / 1000);
  } catch {
    return null;
  }
}

/** A live coordinate is a finite number or a numeric string; rounded to one decimal, else null. */
function liveCoordinate(x: unknown): number | null {
  const n = typeof x === "string" && x.trim() !== "" ? Number(x) : x;
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  const rounded = Math.round(n * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Live parser: one read record per reading. Zones are countries only.
 * Copies no `sensordatavalues`, sensor type or other field.
 */
export function parseSensorLive(
  input: unknown,
  context?: AdapterContext,
): AdapterResult<HeartbeatWitness> {
  const status = context?.httpStatus;
  if (status !== undefined && !(status >= 200 && status <= 299)) {
    return sourceError(`The source answered with HTTP status ${String(status)}.`);
  }

  const parsed = readInput(input);
  if (!parsed.ok) return parsed;
  const rows = parsed.value;
  if (!Array.isArray(rows)) {
    return unexpectedShape("Live response is not a list of readings.");
  }

  const counter = createSkipCounter();
  const devices = new Map<string, DeviceRecord>();
  const reports: HeartbeatReport[] = [];

  for (const row of rows as unknown[]) {
    if (!isLiveReading(row)) {
      counter.skip("bad_reading");
      continue;
    }
    const country = row.location.country.toUpperCase();
    const t = parseLiveTimestamp(row.timestamp);
    if (!isCountryCode(country) || t === null) {
      counter.skip("bad_reading");
      continue;
    }
    const deviceId = String(row.location.id);
    const known = devices.get(deviceId);
    if (known !== undefined && known.zone !== country) {
      counter.skip("zone_conflict");
      continue;
    }
    if (known === undefined) {
      const loc = row.location as unknown as Record<string, unknown>;
      devices.set(deviceId, {
        deviceId,
        zone: country,
        network: null,
        lat: liveCoordinate(loc["latitude"]),
        lon: liveCoordinate(loc["longitude"]),
        isAnchor: false,
      });
    }
    reports.push({ t, deviceId });
    counter.keep();
  }

  const sortedDevices = [...devices.values()].sort((a, b) =>
    compareCodeUnits(a.deviceId, b.deviceId),
  );
  reports.sort((a, b) => a.t - b.t || compareCodeUnits(a.deviceId, b.deviceId));

  return {
    ok: true,
    witness: { kind: "heartbeat", devices: sortedDevices, reports },
    skipReport: counter.report(),
  };
}

/**
 * Skip accounting unit: one read record per sensor record and per report row.
 * `read = kept + skipped` over both inputs.
 */
export function parseSensorArchive(
  sensorsInput: unknown,
  reportsInput: unknown,
  context?: AdapterContext,
): AdapterResult<HeartbeatWitness> {
  const status = context?.httpStatus;
  if (status !== undefined && !(status >= 200 && status <= 299)) {
    return sourceError(`The source answered with HTTP status ${String(status)}.`);
  }

  const sensorsParsed = readInput(sensorsInput);
  if (!sensorsParsed.ok) return sensorsParsed;
  const reportsParsed = readInput(reportsInput);
  if (!reportsParsed.ok) return reportsParsed;

  const sensorRows = sensorsParsed.value;
  const reportRows = reportsParsed.value;
  if (!Array.isArray(sensorRows)) {
    return unexpectedShape("Sensors input is not a list.");
  }
  if (!Array.isArray(reportRows)) {
    return unexpectedShape("Reports input is not a list.");
  }

  const counter = createSkipCounter();

  const valid: SensorRecord[] = [];
  for (const row of sensorRows as unknown[]) {
    if (isSensorRecord(row)) valid.push(row);
    else counter.skip("bad_sensor");
  }
  // Stable sort: lowest sensor_id first, input order breaks ties of a repeated id.
  valid.sort((a, b) => a.sensor_id - b.sensor_id);

  const seenSensorIds = new Set<number>();
  const zoneOfLocation = new Map<number, Zone>();
  const locationOfSensor = new Map<number, string>();
  const devices = new Map<string, DeviceRecord>();

  for (const sensor of valid) {
    const outcome = zoneOfSensor(sensor);
    if ("reason" in outcome) {
      counter.skip(outcome.reason);
      continue;
    }
    if (seenSensorIds.has(sensor.sensor_id)) {
      counter.skip("duplicate_sensor");
      continue;
    }
    seenSensorIds.add(sensor.sensor_id);

    const knownZone = zoneOfLocation.get(sensor.location);
    if (knownZone !== undefined && knownZone !== outcome.zone) {
      counter.skip("zone_conflict");
      continue;
    }
    const deviceId = String(sensor.location);
    if (knownZone === undefined) {
      zoneOfLocation.set(sensor.location, outcome.zone);
      devices.set(deviceId, {
        deviceId,
        zone: outcome.zone,
        network: null,
        lat: sensor.lat ?? null,
        lon: sensor.lon ?? null,
        isAnchor: false,
      });
    }
    locationOfSensor.set(sensor.sensor_id, deviceId);
    counter.keep();
  }

  const reports: HeartbeatReport[] = [];
  for (const row of reportRows as unknown[]) {
    if (!isSensorReport(row)) {
      counter.skip("bad_report");
      continue;
    }
    const deviceId = locationOfSensor.get(row.sensor_id);
    if (deviceId === undefined) {
      counter.skip("unknown_sensor");
      continue;
    }
    reports.push({ t: row.timestamp, deviceId });
    counter.keep();
  }

  const sortedDevices = [...devices.values()].sort((a, b) =>
    compareCodeUnits(a.deviceId, b.deviceId),
  );
  reports.sort((a, b) => a.t - b.t || compareCodeUnits(a.deviceId, b.deviceId));

  return {
    ok: true,
    witness: { kind: "heartbeat", devices: sortedDevices, reports },
    skipReport: counter.report(),
  };
}
