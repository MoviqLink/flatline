import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { AdapterResult, HeartbeatWitness } from "../types.js";
import { parseSensorArchive, parseSensorLive } from "./adapter.js";

// Contract test against the recorded Sensor.Community archive in
// fixtures/sensor-community/, plus inline examples for both parsers.
// Reads only. No network.

const fixturesRoot = fileURLToPath(
  new URL("../../../../fixtures/sensor-community/", import.meta.url),
);
const referencePath = fileURLToPath(
  new URL("../../../../reference/iberia-witnesses.json", import.meta.url),
);

const COUNTRY_OR_REGION = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;

function readGzipJson(path: string): unknown {
  return JSON.parse(gunzipSync(readFileSync(path)).toString("utf8")) as unknown;
}

function eventFolders(): string[] {
  if (!existsSync(fixturesRoot)) return [];
  return readdirSync(fixturesRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
}

interface ReferenceZone {
  devices: number;
}
const reference = JSON.parse(readFileSync(referencePath, "utf8")) as {
  sensorCommunity: { zones: Record<string, ReferenceZone> };
};

function ok(result: AdapterResult<HeartbeatWitness>) {
  if (!result.ok) throw new Error(`expected success, got ${result.error.code}`);
  return result;
}

function failCode(result: AdapterResult<HeartbeatWitness>): string {
  if (result.ok) throw new Error("expected failure, got success");
  return result.error.code;
}

describe("sensor-community contract: recorded archive", () => {
  const folders = eventFolders();

  it("has at least one event folder in fixtures/sensor-community", () => {
    if (folders.length === 0) {
      throw new Error(
        "No event folder found in fixtures/sensor-community: fixtures are never skipped.",
      );
    }
    expect(folders.length).toBeGreaterThan(0);
  });

  for (const folder of folders) {
    it(`parses ${folder}`, () => {
      const dir = join(fixturesRoot, folder);
      const sensors = readGzipJson(join(dir, "sensors.json.gz"));
      const reports = readGzipJson(join(dir, "reports.json.gz"));
      const result = ok(parseSensorArchive(sensors, reports));
      const { witness, skipReport } = result;

      expect(witness.kind).toBe("heartbeat");
      expect("events" in witness).toBe(false);

      expect(skipReport.read).toBe(skipReport.kept + skipReport.skipped);
      expect(skipReport.read).toBe((sensors as unknown[]).length + (reports as unknown[]).length);

      const deviceIds = new Set(witness.devices.map((d) => d.deviceId));
      expect(deviceIds.size).toBe(witness.devices.length);
      for (const d of witness.devices) {
        expect(d.zone).toMatch(COUNTRY_OR_REGION);
      }
      for (const r of witness.reports) {
        expect(Number.isFinite(r.t)).toBe(true);
        expect(deviceIds.has(r.deviceId)).toBe(true);
      }

      const perZone = new Map<string, number>();
      for (const d of witness.devices) perZone.set(d.zone, (perZone.get(d.zone) ?? 0) + 1);

      const expectedZones = Object.keys(reference.sensorCommunity.zones);
      expect(expectedZones.length).toBeGreaterThan(0);
      for (const zone of expectedZones) {
        expect(perZone.get(zone), `devices in ${zone}`).toBe(
          reference.sensorCommunity.zones[zone]?.devices,
        );
      }
    });
  }
});

const sensor = (sensor_id: unknown, location: unknown, extra: Record<string, unknown> = {}) => ({
  sensor_id,
  location,
  lat: 40.4,
  lon: -3.7,
  country: "ES",
  ...extra,
});
const report = (sensor_id: unknown, timestamp: unknown) => ({ sensor_id, timestamp });

const BODY = "SECRET-BODY-TEXT-12345";

describe("parseSensorArchive: inline examples", () => {
  it("returns malformed for text cut before its end", () => {
    const text = JSON.stringify([sensor(1, 10)]);
    expect(failCode(parseSensorArchive(text.slice(0, text.length - 3), "[]"))).toBe("malformed");
    expect(failCode(parseSensorArchive("[]", text.slice(0, 5)))).toBe("malformed");
  });

  it("returns malformed for non-JSON text", () => {
    expect(failCode(parseSensorArchive("not json at all", "[]"))).toBe("malformed");
  });

  it("returns unexpected_shape for a wrong top-level shape", () => {
    expect(failCode(parseSensorArchive({ a: 1 }, []))).toBe("unexpected_shape");
    expect(failCode(parseSensorArchive([], "42"))).toBe("unexpected_shape");
  });

  it("returns source_error for a status outside 200 to 299, without body text", () => {
    for (const httpStatus of [199, 301, 404, 500]) {
      const r = parseSensorArchive(BODY, BODY, { httpStatus });
      expect(failCode(r)).toBe("source_error");
      if (!r.ok) {
        expect(r.error.message).toContain(String(httpStatus));
        expect(r.error.message).not.toContain(BODY);
      }
    }
  });

  it("gives no source_error without a status", () => {
    const r = parseSensorArchive([], []);
    expect(r.ok).toBe(true);
    const withOk = parseSensorArchive([], [], { httpStatus: 200 });
    expect(withOk.ok).toBe(true);
  });

  it("skips bad_sensor", () => {
    const r = ok(
      parseSensorArchive(
        [
          sensor("1", 10),
          sensor(2, 1.5),
          sensor(3, 12, { lat: "x" }),
          { location: 5 },
          sensor(4, 13),
        ],
        [],
      ),
    );
    expect(r.skipReport.byReason).toEqual({ bad_sensor: 4 });
    expect(r.skipReport).toMatchObject({ read: 5, kept: 1, skipped: 4 });
  });

  it("skips bad_zone", () => {
    const r = ok(
      parseSensorArchive(
        [sensor(1, 10, { region: "es-ib" }), sensor(2, 11, { region: "ES-ABCD" })],
        [],
      ),
    );
    expect(r.skipReport.byReason).toEqual({ bad_zone: 2 });
    expect(r.witness.devices).toEqual([]);
  });

  it("skips no_zone", () => {
    const r = ok(
      parseSensorArchive(
        [
          sensor(1, 10, { country: undefined }),
          sensor(2, 11, { country: "ESP" }),
          sensor(3, 12, { country: null }),
        ],
        [],
      ),
    );
    expect(r.skipReport.byReason).toEqual({ no_zone: 3 });
  });

  it("keeps the first of a repeated sensor_id and counts the rest as duplicate_sensor", () => {
    const r = ok(
      parseSensorArchive([sensor(1, 10), sensor(1, 10), sensor(1, 10)], [report(1, 100)]),
    );
    expect(r.skipReport.byReason).toEqual({ duplicate_sensor: 2 });
    expect(r.witness.devices).toHaveLength(1);
    expect(r.witness.reports).toEqual([{ t: 100, deviceId: "10" }]);
  });

  it("skips zone_conflict for a Location whose sensors disagree on zone", () => {
    const r = ok(
      parseSensorArchive(
        [sensor(1, 10, { region: "ES-IB" }), sensor(2, 10), sensor(3, 10, { region: "ES-IB" })],
        [report(2, 5)],
      ),
    );
    expect(r.skipReport.byReason).toEqual({ zone_conflict: 1, unknown_sensor: 1 });
    expect(r.witness.devices.map((d) => d.zone)).toEqual(["ES-IB"]);
  });

  it("skips unknown_sensor", () => {
    const r = ok(parseSensorArchive([sensor(1, 10)], [report(1, 5), report(99, 6)]));
    expect(r.skipReport.byReason).toEqual({ unknown_sensor: 1 });
    expect(r.witness.reports).toEqual([{ t: 5, deviceId: "10" }]);
  });

  it("skips bad_report", () => {
    const r = ok(
      parseSensorArchive(
        [sensor(1, 10)],
        [
          report(1, "5"),
          report(1, 1.5),
          report(1, null),
          report("1", 5),
          { timestamp: 5 },
          report(1, 7),
        ],
      ),
    );
    expect(r.skipReport.byReason).toEqual({ bad_report: 5 });
    expect(r.skipReport).toMatchObject({ read: 7, kept: 2, skipped: 5 });
  });

  it("keeps one report per row for several sensors of one Location, and ignores sensor_type", () => {
    const r = ok(
      parseSensorArchive(
        [sensor(1, 10, { sensor_type: "SDS011" }), sensor(2, 10)],
        [report(1, 5), report(2, 5)],
      ),
    );
    expect(r.witness.devices).toHaveLength(1);
    expect(r.witness.reports).toHaveLength(2);
    expect(JSON.stringify(r.witness)).not.toContain("SDS011");
  });
});

const reading = (
  id: unknown,
  country: unknown,
  timestamp: unknown,
  extra: Record<string, unknown> = {},
) => ({
  timestamp,
  location: { id, country, latitude: "40.4567", longitude: "-3.7654", ...extra },
  sensordatavalues: [{ value_type: "P1", value: "12.3" }],
  sensor: { id: 1, sensor_type: { name: "SDS011" } },
});

describe("parseSensorLive: inline examples", () => {
  it("converts the timestamp from UTC and writes the location id as a decimal string", () => {
    const r = ok(parseSensorLive([reading(77, "es", "2025-04-28 10:33:00")]));
    expect(r.witness.reports).toEqual([
      { t: Date.UTC(2025, 3, 28, 10, 33, 0) / 1000, deviceId: "77" },
    ]);
    expect(r.skipReport).toEqual({ read: 1, kept: 1, skipped: 0, byReason: {} });
  });

  it("rounds coordinates to one decimal", () => {
    const r = ok(parseSensorLive([reading(77, "ES", "2025-04-28 10:33:00")]));
    expect(r.witness.devices).toHaveLength(1);
    expect(r.witness.devices[0]).toMatchObject({
      lat: 40.5,
      lon: -3.8,
      network: null,
      isAnchor: false,
    });
  });

  it("uses country-only upper-case zones", () => {
    const r = ok(
      parseSensorLive([
        reading(1, "pt", "2025-04-28 10:00:00"),
        reading(2, "Es", "2025-04-28 10:01:00"),
      ]),
    );
    expect(r.witness.devices.map((d) => d.zone)).toEqual(["PT", "ES"]);
  });

  it("copies no sensordatavalues or sensor type", () => {
    const r = ok(parseSensorLive([reading(1, "ES", "2025-04-28 10:00:00")]));
    const text = JSON.stringify(r.witness);
    expect(text).not.toContain("sensordatavalues");
    expect(text).not.toContain("SDS011");
    expect(text).not.toContain("P1");
    expect("events" in r.witness).toBe(false);
  });

  it("returns malformed for cut text and non-JSON text", () => {
    const text = JSON.stringify([reading(1, "ES", "2025-04-28 10:00:00")]);
    expect(failCode(parseSensorLive(text.slice(0, text.length - 4)))).toBe("malformed");
    expect(failCode(parseSensorLive("<html>nope</html>"))).toBe("malformed");
  });

  it("returns unexpected_shape when the response is not a list", () => {
    expect(failCode(parseSensorLive({ readings: [] }))).toBe("unexpected_shape");
    expect(failCode(parseSensorLive("7"))).toBe("unexpected_shape");
  });

  it("returns source_error for a status outside 200 to 299, without body text", () => {
    const r = parseSensorLive(BODY, { httpStatus: 503 });
    expect(failCode(r)).toBe("source_error");
    if (!r.ok) {
      expect(r.error.message).toContain("503");
      expect(r.error.message).not.toContain(BODY);
    }
  });

  it("gives no source_error without a status", () => {
    expect(parseSensorLive([]).ok).toBe(true);
  });

  it("skips bad_reading", () => {
    const r = ok(
      parseSensorLive([
        reading("x", "ES", "2025-04-28 10:00:00"),
        reading(1, 5, "2025-04-28 10:00:00"),
        reading(2, "ES", 12345),
        reading(3, "ES", "2025-13-45 10:00:00"),
        reading(4, "ESP", "2025-04-28 10:00:00"),
        { timestamp: "2025-04-28 10:00:00" },
        reading(5, "ES", "2025-04-28 10:00:00"),
      ]),
    );
    expect(r.skipReport.byReason).toEqual({ bad_reading: 6 });
    expect(r.skipReport).toMatchObject({ read: 7, kept: 1, skipped: 6 });
  });

  it("skips zone_conflict for a Location seen in two countries", () => {
    const r = ok(
      parseSensorLive([
        reading(1, "ES", "2025-04-28 10:00:00"),
        reading(1, "PT", "2025-04-28 10:01:00"),
        reading(1, "ES", "2025-04-28 10:02:00"),
      ]),
    );
    expect(r.skipReport.byReason).toEqual({ zone_conflict: 1 });
    expect(r.witness.devices).toHaveLength(1);
    expect(r.witness.reports).toHaveLength(2);
  });
});
