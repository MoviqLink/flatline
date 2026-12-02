import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { AdapterResult, HeartbeatWitness } from "../types.js";
import { parseWsprArchive, parseWsprLive } from "./adapter.js";

// Contract test against the recorded WSPR archives in fixtures/wspr/ and the
// reference counts in reference/iberia-witnesses.json. Read only, no network.

const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const fixtureRoot = join(repoRoot, "fixtures", "wspr");
const referencePath = join(repoRoot, "reference", "iberia-witnesses.json");

const ZONE = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;

interface ReferenceFile {
  wspr: { zones: Record<string, { devices: number }> };
}

function readGzJson(path: string): unknown {
  return JSON.parse(gunzipSync(readFileSync(path)).toString("utf8"));
}

function eventFolders(): string[] {
  if (!existsSync(fixtureRoot)) return [];
  return readdirSync(fixtureRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
}

function ok(result: AdapterResult<HeartbeatWitness>) {
  if (!result.ok) throw new Error(`expected success, got ${result.error.code}`);
  return result;
}

function fail(result: AdapterResult<HeartbeatWitness>) {
  if (result.ok) throw new Error("expected a failure");
  return result.error;
}

describe("wspr contract: recorded archives", () => {
  const folders = eventFolders();

  it("finds at least one event folder in fixtures/wspr", () => {
    if (folders.length === 0) {
      throw new Error("fixtures/wspr has no event folder; these fixtures are committed");
    }
    expect(folders.length).toBeGreaterThan(0);
  });

  for (const folder of folders) {
    it(`parses ${folder}`, () => {
      const rawReceivers = readGzJson(join(fixtureRoot, folder, "receivers.json.gz"));
      const rawReports = readGzJson(join(fixtureRoot, folder, "reports.json.gz"));
      const reference = JSON.parse(readFileSync(referencePath, "utf8")) as ReferenceFile;

      const result = ok(parseWsprArchive(rawReceivers, rawReports));
      const { witness, skipReport } = result;

      expect(witness.kind).toBe("heartbeat");
      expect("events" in witness).toBe(false);
      expect(skipReport.read).toBe(skipReport.kept + skipReport.skipped);
      expect(skipReport.read).toBe(
        (rawReceivers as unknown[]).length + (rawReports as unknown[]).length,
      );

      const ids = new Set(witness.devices.map((d) => d.deviceId));
      expect(ids.size).toBe(witness.devices.length);
      for (const d of witness.devices) {
        expect(d.zone).toMatch(ZONE);
        expect(d.zone.length).toBeGreaterThan(0);
        // No position finer than the centre of a four-character locator.
        if (d.lat !== null && d.lon !== null) {
          expect(Number.isInteger(d.lat - 0.5)).toBe(true);
          expect(Number.isInteger((d.lon + 179) / 2)).toBe(true);
        }
        expect(Object.keys(d).sort()).toEqual(
          ["deviceId", "isAnchor", "lat", "lon", "network", "zone"].sort(),
        );
      }
      for (const r of witness.reports) {
        expect(Number.isFinite(r.t)).toBe(true);
        expect(ids.has(r.deviceId)).toBe(true);
      }

      // Every deviceId equals the fixture rx.
      const fixtureRx = new Set((rawReceivers as { rx: string }[]).map((r) => r.rx));
      for (const id of ids) expect(fixtureRx.has(id)).toBe(true);
      const reportRx = new Set((rawReports as { rx: string }[]).map((r) => r.rx));
      for (const r of witness.reports) expect(reportRx.has(r.deviceId)).toBe(true);

      // Devices per zone equal the reference file.
      const perZone = new Map<string, number>();
      for (const d of witness.devices) perZone.set(d.zone, (perZone.get(d.zone) ?? 0) + 1);
      const zones = Object.entries(reference.wspr.zones);
      expect(zones.length).toBeGreaterThan(0);
      for (const [zone, expected] of zones) {
        expect({ zone, devices: perZone.get(zone) ?? 0 }).toEqual({
          zone,
          devices: expected.devices,
        });
      }
    });
  }
});

const rec = (rx: unknown, extra: Record<string, unknown> = {}) => ({
  rx,
  loc: "IN71",
  country: "ES",
  region: null,
  ...extra,
});
const rep = (rx: unknown, timestamp: unknown = 1000, extra: Record<string, unknown> = {}) => ({
  rx,
  timestamp,
  spots: 1,
  ...extra,
});

describe("wspr contract: archive parser inline examples", () => {
  const valid = JSON.stringify([rec("EA1AAA")]);
  const validReports = JSON.stringify([rep("EA1AAA")]);

  it("returns malformed for text cut before its end and for non-JSON text", () => {
    expect(fail(parseWsprArchive(valid.slice(0, -3), validReports)).code).toBe("malformed");
    expect(fail(parseWsprArchive(valid, validReports.slice(0, -3))).code).toBe("malformed");
    expect(fail(parseWsprArchive("not json at all", validReports)).code).toBe("malformed");
  });

  it("returns unexpected_shape for a wrong top-level shape", () => {
    expect(fail(parseWsprArchive({ rx: "A" }, [])).code).toBe("unexpected_shape");
    expect(fail(parseWsprArchive([], "42")).code).toBe("unexpected_shape");
  });

  it("returns source_error for a bad HTTP status without body text", () => {
    const secret = "secret-body-text";
    const e = fail(parseWsprArchive(secret, [{ note: secret }], { httpStatus: 503 }));
    expect(e.code).toBe("source_error");
    expect(e.message).toContain("503");
    expect(e.message).not.toContain(secret);
    expect(fail(parseWsprArchive([], [], { httpStatus: 199 })).code).toBe("source_error");
    expect(fail(parseWsprArchive([], [], { httpStatus: 300 })).code).toBe("source_error");
  });

  it("does not return source_error without a status or with 200", () => {
    expect(parseWsprArchive([], []).ok).toBe(true);
    expect(parseWsprArchive([], [], { httpStatus: 200 }).ok).toBe(true);
  });

  it("counts bad_receiver", () => {
    const r = ok(
      parseWsprArchive(
        [rec(undefined), rec(42), rec("   "), rec("EA1BBB", { loc: "IN71AB" }), rec("EA1OK")],
        [],
      ),
    );
    expect(r.skipReport).toEqual({ read: 5, kept: 1, skipped: 4, byReason: { bad_receiver: 4 } });
    expect(r.witness.devices.map((d) => d.deviceId)).toEqual(["EA1OK"]);
  });

  it("counts duplicate_device and keeps the first", () => {
    const r = ok(
      parseWsprArchive(
        [rec("EA1AAA", { loc: "IN71" }), rec(" ea1aaa ", { loc: "IM76" }), rec("EA1BBB")],
        [],
      ),
    );
    expect(r.skipReport.byReason).toEqual({ duplicate_device: 1 });
    expect(r.skipReport).toMatchObject({ read: 3, kept: 2, skipped: 1 });
    const d = r.witness.devices.find((x) => x.deviceId === "EA1AAA");
    expect(d?.lat).toBe(41.5);
    expect(d?.lon).toBe(-5);
  });

  it("counts bad_zone and no_zone", () => {
    const r = ok(
      parseWsprArchive(
        [
          rec("A1", { region: "es-ib" }),
          rec("A2", { region: "ES-TOOLONG" }),
          rec("A3", { country: null, region: null }),
          rec("A4", { country: "Spain" }),
          rec("A5", { region: "ES-IB" }),
          rec("A6", { country: "pt" }),
        ],
        [],
      ),
    );
    expect(r.skipReport.byReason).toEqual({ bad_zone: 2, no_zone: 2 });
    expect(r.skipReport).toMatchObject({ read: 6, kept: 2, skipped: 4 });
    expect(r.witness.devices.map((d) => [d.deviceId, d.zone])).toEqual([
      ["A5", "ES-IB"],
      ["A6", "PT"],
    ]);
  });

  it("counts unknown_receiver and bad_report", () => {
    const r = ok(
      parseWsprArchive(
        [rec("EA1AAA")],
        [
          rep("EA1AAA", 10),
          rep("EA9ZZZ", 10),
          rep(undefined, 10),
          rep("EA1AAA", "10"),
          rep("EA1AAA", Number.NaN),
          { rx: "EA1AAA" },
          rep("EA1AAA", 10, { spots: 0 }),
          rep("EA1AAA", 10, { spots: -2 }),
          rep("EA1AAA", 10, { spots: "3" }),
          "junk",
        ],
      ),
    );
    expect(r.skipReport.byReason).toEqual({ unknown_receiver: 2, bad_report: 7 });
    expect(r.skipReport).toMatchObject({ read: 11, kept: 2, skipped: 9 });
  });

  it("does not drop a second reading in the same slot", () => {
    const r = ok(parseWsprArchive([rec("EA1AAA")], [rep("EA1AAA", 10), rep("EA1AAA", 10)]));
    expect(r.witness.reports).toHaveLength(2);
  });

  it("gives the same output for a permutation of the report rows", () => {
    const reports = [rep("EA1B", 30), rep("EA1A", 20), rep("EA1B", 10)];
    const receivers = [rec("EA1B"), rec("EA1A")];
    const a = parseWsprArchive(receivers, reports);
    const b = parseWsprArchive([...receivers].reverse(), [...reports].reverse());
    expect(a).toEqual(b);
  });
});

type Col = { name: string; type: string };
const META: Col[] = [
  { name: "t", type: "UInt32" },
  { name: "rx_sign", type: "String" },
  { name: "loc", type: "String" },
  { name: "n", type: "UInt64" },
];
const live = (meta: unknown, data: unknown, extra: Record<string, unknown> = {}) => ({
  meta,
  data,
  rows: 1,
  statistics: { elapsed: 0.1 },
  ...extra,
});

describe("wspr contract: live parser inline examples", () => {
  const rows = [
    [1000, "EA1AAA", "IN71", 5],
    [1000, "EA1BBB", "IM76", "7"],
    [1120, "EA1AAA", "IN71", 2],
  ];
  const base = live(META, rows);

  it("returns malformed for cut text and non-JSON text", () => {
    const text = JSON.stringify(base);
    expect(fail(parseWsprLive(text.slice(0, -10), "ES")).code).toBe("malformed");
    expect(fail(parseWsprLive("<html>nope</html>", "ES")).code).toBe("malformed");
  });

  it("returns unexpected_shape for a wrong shape", () => {
    expect(fail(parseWsprLive([], "ES")).code).toBe("unexpected_shape");
    expect(fail(parseWsprLive({ meta: META }, "ES")).code).toBe("unexpected_shape");
    expect(fail(parseWsprLive({ meta: {}, data: [] }, "ES")).code).toBe("unexpected_shape");
    expect(fail(parseWsprLive({ meta: META, data: "x" }, "ES")).code).toBe("unexpected_shape");
  });

  it("returns source_error for a bad HTTP status without body text", () => {
    const secret = "secret-body-text";
    const e = fail(parseWsprLive(secret, "ES", { httpStatus: 500 }));
    expect(e.code).toBe("source_error");
    expect(e.message).toContain("500");
    expect(e.message).not.toContain(secret);
  });

  it("parses a valid payload with the zone argument and one report per pair", () => {
    const r = ok(parseWsprLive(base, "ES-IB"));
    expect(r.witness.devices.map((d) => [d.deviceId, d.zone])).toEqual([
      ["EA1AAA", "ES-IB"],
      ["EA1BBB", "ES-IB"],
    ]);
    expect(r.witness.reports).toEqual([
      { t: 1000, deviceId: "EA1AAA" },
      { t: 1000, deviceId: "EA1BBB" },
      { t: 1120, deviceId: "EA1AAA" },
    ]);
    expect(r.skipReport).toEqual({ read: 3, kept: 3, skipped: 0, byReason: {} });
  });

  it("gives the same output when meta lists the columns in another order", () => {
    const order = [3, 1, 0, 2];
    const meta = order.map((i) => META[i]);
    const data = rows.map((row) => order.map((i) => row[i]));
    expect(parseWsprLive(live(meta, data), "ES")).toEqual(parseWsprLive(base, "ES"));
  });

  it("returns unexpected_shape when a needed column is missing", () => {
    for (const missing of ["t", "rx_sign", "loc", "n"]) {
      const idx = META.findIndex((c) => c.name === missing);
      const meta = META.filter((_, i) => i !== idx);
      const data = rows.map((row) => row.filter((_, i) => i !== idx));
      expect(fail(parseWsprLive(live(meta, data), "ES")).code).toBe("unexpected_shape");
    }
  });

  it("gives the same output with extra columns, including lat and lon", () => {
    const meta = [
      { name: "lat", type: "Float32" },
      ...META.slice(0, 2),
      { name: "lon", type: "Float32" },
      ...META.slice(2),
      { name: "operator", type: "String" },
    ];
    const data = rows.map((row) => [40.123456, row[0], row[1], -3.987654, row[2], row[3], "Jane"]);
    const withExtra = ok(parseWsprLive(live(meta, data), "ES"));
    expect(withExtra).toEqual(ok(parseWsprLive(base, "ES")));
    expect(JSON.stringify(withExtra)).not.toContain("40.123");
    expect(JSON.stringify(withExtra)).not.toContain("Jane");
  });

  it("skips a date-time string in t under bad_row", () => {
    const r = ok(
      parseWsprLive(
        live(META, [
          ["2025-04-28 10:00:00", "EA1AAA", "IN71", 1],
          [1000, "EA1AAA", "IN71", 1],
        ]),
        "ES",
      ),
    );
    expect(r.skipReport).toEqual({ read: 2, kept: 1, skipped: 1, byReason: { bad_row: 1 } });
  });

  it("keeps n as a number and as a digit string", () => {
    const r = ok(
      parseWsprLive(
        live(META, [
          [1000, "EA1AAA", "IN71", 12],
          [1001, "EA1AAA", "IN71", "12"],
        ]),
        "ES",
      ),
    );
    expect(r.skipReport).toMatchObject({ read: 2, kept: 2, skipped: 0 });
    expect(r.witness.reports).toHaveLength(2);
  });

  it("skips every other bad row under bad_row", () => {
    const r = ok(
      parseWsprLive(
        live(META, [
          { t: 1000, rx_sign: "EA1AAA", loc: "IN71", n: 1 },
          "EA1AAA",
          [1000, undefined, "IN71", 1],
          [1000, "   ", "IN71", 1],
          [1000, 7, "IN71", 1],
          [Number.NaN, "EA1AAA", "IN71", 1],
          [1000, "EA1AAA", "IN71", "1x"],
          [1000, "EA1AAA", "IN71", ""],
          [1000, "EA1AAA", "IN71", null],
          [1000, "EA1AAA", "IN71", 1],
        ]),
        "ES",
      ),
    );
    expect(r.skipReport).toEqual({ read: 10, kept: 1, skipped: 9, byReason: { bad_row: 9 } });
  });

  it("counts a repeated (t, id) pair as duplicate_report", () => {
    const r = ok(
      parseWsprLive(
        live(META, [
          [1000, "EA1AAA", "IN71", 1],
          [1000, " ea1aaa", "IN71", 2],
          [1001, "EA1AAA", "IN71", 1],
        ]),
        "ES",
      ),
    );
    expect(r.skipReport).toEqual({
      read: 3,
      kept: 2,
      skipped: 1,
      byReason: { duplicate_report: 1 },
    });
    expect(r.witness.devices).toHaveLength(1);
  });

  it("uses only the first four characters of loc and sets null for an invalid locator", () => {
    const r = ok(
      parseWsprLive(
        live(META, [
          [1000, "EA1AAA", "IN71tt", 1],
          [1000, "EA1BBB", "ZZ99", 1],
          [1000, "EA1CCC", "", 1],
          [1000, "EA1DDD", null, 1],
        ]),
        "ES",
      ),
    );
    const byId = new Map(r.witness.devices.map((d) => [d.deviceId, d]));
    expect(byId.get("EA1AAA")).toMatchObject({ lat: 41.5, lon: -5 });
    for (const id of ["EA1BBB", "EA1CCC", "EA1DDD"]) {
      expect(byId.get(id)).toMatchObject({ lat: null, lon: null });
    }
    expect(JSON.stringify(r)).not.toContain("IN71tt");
  });
});

describe("wspr contract: receiver identity", () => {
  it("gives the same deviceId in both parsers for one call sign in another case with spaces", () => {
    const archive = ok(parseWsprArchive([rec("EA1AAA/1")], [rep("EA1AAA/1")]));
    const liveResult = ok(parseWsprLive(live(META, [[1000, "  ea1aaa/1 ", "IN71", 3]]), "ES"));
    const archiveShifted = ok(parseWsprArchive([rec(" ea1aaa/1  ")], [rep("Ea1aAa/1 ")]));
    expect(liveResult.witness.devices[0]?.deviceId).toBe("EA1AAA/1");
    expect(liveResult.witness.devices[0]?.deviceId).toBe(archive.witness.devices[0]?.deviceId);
    expect(liveResult.witness.reports[0]?.deviceId).toBe(archive.witness.reports[0]?.deviceId);
    expect(archiveShifted.witness.devices[0]?.deviceId).toBe("EA1AAA/1");
    expect(archiveShifted.witness.reports[0]?.deviceId).toBe("EA1AAA/1");
  });
});
