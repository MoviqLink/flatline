// WSPR adapter. Pure: no network, no clock, no file system. Turns the reduced
// receiver and report archives into a Heartbeat_Witness. A receiver only
// reports while it is alive, so the adapter returns no up or down event. The
// call sign is the only key of a receiver and nothing about its operator is
// read or kept. Never throws.

import { createSkipCounter, readInput, sourceError, unexpectedShape } from "../result.js";
import type {
  AdapterContext,
  AdapterResult,
  DeviceRecord,
  HeartbeatReport,
  HeartbeatWitness,
} from "../types.js";
import {
  isCountryCode,
  isReceiverRecord,
  isRegionZone,
  isWsprReport,
  normaliseCallSign,
} from "./guards.js";
import { locatorCentre } from "./locator.js";

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** Code-unit order comparison. */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Parse the receiver and report archives of one event.
 *
 * Skip accounting unit: one read record per receiver record plus one per report
 * record, so `read = kept + skipped` over both inputs.
 */
export function parseWsprArchive(
  receiversInput: unknown,
  reportsInput: unknown,
  context?: AdapterContext,
): AdapterResult<HeartbeatWitness> {
  const status = context?.httpStatus;
  if (status !== undefined && (!Number.isFinite(status) || status < 200 || status > 299)) {
    return sourceError(`The source answered with HTTP status ${String(status)}.`);
  }

  const receivers = readInput(receiversInput);
  if (!receivers.ok) return receivers;
  const reports = readInput(reportsInput);
  if (!reports.ok) return reports;

  if (!Array.isArray(receivers.value) || !Array.isArray(reports.value)) {
    return unexpectedShape("Receivers and reports must each be a list.");
  }

  const counter = createSkipCounter();
  const devices = new Map<string, DeviceRecord>();

  for (const raw of receivers.value as unknown[]) {
    if (!isReceiverRecord(raw)) {
      counter.skip("bad_receiver");
      continue;
    }
    const id = normaliseCallSign(raw.rx);
    if (id === null) {
      counter.skip("bad_receiver");
      continue;
    }

    let zone: string | null = null;
    if (raw.region !== undefined && raw.region !== null) {
      if (!isRegionZone(raw.region)) {
        counter.skip("bad_zone");
        continue;
      }
      zone = raw.region;
    } else if (typeof raw.country === "string") {
      const country = raw.country.toUpperCase();
      if (isCountryCode(country)) zone = country;
    }
    if (zone === null) {
      counter.skip("no_zone");
      continue;
    }

    if (devices.has(id)) {
      counter.skip("duplicate_device");
      continue;
    }

    const centre = typeof raw.loc === "string" ? locatorCentre(raw.loc) : null;
    devices.set(id, {
      deviceId: id,
      zone,
      network: null,
      lat: centre === null ? null : centre.lat,
      lon: centre === null ? null : centre.lon,
      isAnchor: false,
    });
    counter.keep();
  }

  const kept: HeartbeatReport[] = [];
  for (const raw of reports.value as unknown[]) {
    if (!isWsprReport(raw)) {
      counter.skip("bad_report");
      continue;
    }
    const id = isObject(raw) ? normaliseCallSign(raw.rx) : null;
    if (id === null || !devices.has(id)) {
      counter.skip("unknown_receiver");
      continue;
    }
    kept.push({ t: raw.timestamp, deviceId: id });
    counter.keep();
  }

  kept.sort((a, b) => a.t - b.t || compareText(a.deviceId, b.deviceId));
  const sortedDevices = [...devices.values()].sort((a, b) => compareText(a.deviceId, b.deviceId));

  return {
    ok: true,
    witness: { kind: "heartbeat", devices: sortedDevices, reports: kept },
    skipReport: counter.report(),
  };
}

const LIVE_COLUMNS = ["t", "rx_sign", "loc", "n"] as const;

function isDigitString(x: unknown): boolean {
  return typeof x === "string" && /^[0-9]+$/.test(x);
}

/**
 * Parse a wspr.live `FORMAT JSONCompact` result for one zone.
 *
 * Columns `t`, `rx_sign`, `loc` and `n` are found by name in `meta`; any other
 * column or top-level key is ignored and never copied. Every receiver of the
 * payload gets the `zone` argument and the centre of the first four characters
 * of its locator. `n` is checked and then discarded.
 *
 * Skip accounting unit: one read record per row of `data`, so
 * `read = kept + skipped`. A repeated `(t, receiver)` pair counts under
 * `duplicate_report`.
 */
export function parseWsprLive(
  input: unknown,
  zone: string,
  context?: AdapterContext,
): AdapterResult<HeartbeatWitness> {
  const status = context?.httpStatus;
  if (status !== undefined && (!Number.isFinite(status) || status < 200 || status > 299)) {
    return sourceError(`The source answered with HTTP status ${String(status)}.`);
  }

  const parsed = readInput(input);
  if (!parsed.ok) return parsed;
  const root = parsed.value;
  if (!isObject(root) || !Array.isArray(root["meta"]) || !Array.isArray(root["data"])) {
    return unexpectedShape("The payload must be an object with meta and data lists.");
  }

  const index = new Map<string, number>();
  (root["meta"] as unknown[]).forEach((col, i) => {
    if (isObject(col) && typeof col["name"] === "string" && !index.has(col["name"])) {
      index.set(col["name"], i);
    }
  });
  const [iT, iRx, iLoc, iN] = LIVE_COLUMNS.map((name) => index.get(name));
  if (iT === undefined || iRx === undefined || iLoc === undefined || iN === undefined) {
    return unexpectedShape("The meta list lacks one of the columns t, rx_sign, loc or n.");
  }

  const counter = createSkipCounter();
  const devices = new Map<string, DeviceRecord>();
  const seen = new Set<string>();
  const kept: HeartbeatReport[] = [];

  for (const row of root["data"] as unknown[]) {
    if (!Array.isArray(row)) {
      counter.skip("bad_row");
      continue;
    }
    const cells = row as unknown[];
    const id = normaliseCallSign(cells[iRx]);
    const t = cells[iT];
    const n = cells[iN];
    if (
      id === null ||
      typeof t !== "number" ||
      !Number.isFinite(t) ||
      !((typeof n === "number" && Number.isFinite(n)) || isDigitString(n))
    ) {
      counter.skip("bad_row");
      continue;
    }

    if (!devices.has(id)) {
      const loc = cells[iLoc];
      const centre = typeof loc === "string" ? locatorCentre(loc.trim().slice(0, 4)) : null;
      devices.set(id, {
        deviceId: id,
        zone,
        network: null,
        lat: centre === null ? null : centre.lat,
        lon: centre === null ? null : centre.lon,
        isAnchor: false,
      });
    }

    const key = `${String(t)}\u0000${id}`;
    if (seen.has(key)) {
      counter.skip("duplicate_report");
      continue;
    }
    seen.add(key);
    kept.push({ t, deviceId: id });
    counter.keep();
  }

  kept.sort((a, b) => a.t - b.t || compareText(a.deviceId, b.deviceId));
  const sortedDevices = [...devices.values()].sort((a, b) => compareText(a.deviceId, b.deviceId));

  return {
    ok: true,
    witness: { kind: "heartbeat", devices: sortedDevices, reports: kept },
    skipReport: counter.report(),
  };
}
