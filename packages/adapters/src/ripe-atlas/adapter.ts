/**
 * RIPE Atlas adapter. Pure: no network, no file system, no clock.
 *
 * `parseProbeArchive` turns the daily probe archive into one Population per
 * country. `parseConnections` turns the connection log into device events.
 */

import { createSkipCounter, readInput, success, unexpectedShape } from "../result.js";
import type {
  AdapterResult,
  DeviceEvent,
  DeviceRecord,
  DeviceWitness,
  Population,
} from "../types.js";
import { isConnectionLog, isConnectionRecord, isProbe, isProbeArchive } from "./guards.js";

const ALPHA2 = /^[A-Z]{2}$/;

/**
 * Parse the probe archive (parsed JSON or its text).
 *
 * Returns one DeviceRecord per probe with a valid country code, grouped into a
 * Population per zone. `events` is always empty here. Never throws.
 */
export function parseProbeArchive(input: unknown): AdapterResult<DeviceWitness> {
  const read = readInput(input);
  if (!read.ok) return read;
  const archive = read.value;
  if (!isProbeArchive(archive)) {
    return unexpectedShape("Probe archive must be an object with `meta` and an `objects` array.");
  }

  const counter = createSkipCounter();
  const seen = new Set<number>();
  const byZone = new Map<string, { connected: number; devices: DeviceRecord[] }>();

  for (const raw of archive.objects) {
    if (!isProbe(raw)) {
      counter.skip("bad_probe");
      continue;
    }
    if (seen.has(raw.id)) {
      counter.skip("duplicate_device");
      continue;
    }
    seen.add(raw.id);

    const zone = typeof raw.country_code === "string" ? raw.country_code.toUpperCase() : "";
    if (!ALPHA2.test(zone)) {
      counter.skip("no_country");
      continue;
    }
    if (typeof raw.latitude !== "number" || typeof raw.longitude !== "number") {
      counter.skip("bad_probe");
      continue;
    }

    const device: DeviceRecord = {
      deviceId: String(raw.id),
      zone,
      network: raw.asn_v4 ?? null,
      lat: raw.latitude,
      lon: raw.longitude,
      isAnchor: (raw as { is_anchor?: unknown }).is_anchor === true,
    };

    let entry = byZone.get(zone);
    if (entry === undefined) {
      entry = { connected: 0, devices: [] };
      byZone.set(zone, entry);
    }
    entry.devices.push(device);
    if (raw.status_name === "Connected") entry.connected += 1;
    counter.keep();
  }

  const populations: Population[] = [...byZone.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([zone, e]) => ({ zone, count: e.connected, devices: e.devices }));

  return success({ kind: "device", populations, events: [] }, counter.report());
}

/** The witness produced by a successful `parseProbeArchive`. */
export type ParsedProbeArchive = DeviceWitness;

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function compareEvents(a: DeviceEvent, b: DeviceEvent): number {
  if (a.t !== b.t) return a.t - b.t;
  const byId = cmp(a.deviceId, b.deviceId);
  if (byId !== 0) return byId;
  const byKind = cmp(a.kind, b.kind);
  if (byKind !== 0) return byKind;
  // Last tie-break so that the order never depends on the input order.
  if (a.network === b.network) return 0;
  if (a.network === null) return -1;
  if (b.network === null) return 1;
  return a.network - b.network;
}

/**
 * Parse the connection log (parsed JSON or its text) against the probes of an
 * already parsed archive. The zone of an event comes from the probe; `network`
 * is the record's own `asn`, kept as given (null stays null). Records are never
 * turned into anything but `up` or `down` events, and the result does not
 * depend on the order of the input. `populations` is always empty. Never throws.
 */
export function parseConnections(
  connectionsInput: unknown,
  probeArchive: ParsedProbeArchive,
): AdapterResult<DeviceWitness> {
  const read = readInput(connectionsInput);
  if (!read.ok) return read;
  const log = read.value;
  if (!isConnectionLog(log)) {
    return unexpectedShape("Connection log must be an array of records.");
  }

  const zoneOf = new Map<string, string>();
  for (const population of probeArchive.populations) {
    for (const device of population.devices) {
      if (!zoneOf.has(device.deviceId)) zoneOf.set(device.deviceId, device.zone);
    }
  }

  const counter = createSkipCounter();
  const events: DeviceEvent[] = [];

  for (const raw of log) {
    if (!isConnectionRecord(raw)) {
      counter.skip("bad_record");
      continue;
    }
    const kind = raw.event === "disconnect" ? "down" : raw.event === "connect" ? "up" : undefined;
    if (kind === undefined) {
      counter.skip("unknown_event");
      continue;
    }
    const deviceId = String(raw.prb_id);
    const zone = zoneOf.get(deviceId);
    if (zone === undefined || zone === "") {
      counter.skip("unknown_probe");
      continue;
    }
    events.push({ t: raw.timestamp, deviceId, zone, network: raw.asn, kind });
    counter.keep();
  }

  events.sort(compareEvents);
  return success({ kind: "device", populations: [], events }, counter.report());
}
