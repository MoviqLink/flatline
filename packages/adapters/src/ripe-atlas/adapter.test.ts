import { describe, expect, it } from "vitest";

import type { AdapterResult, DeviceWitness } from "../types.js";
import { parseConnections, parseProbeArchive } from "./adapter.js";

type Probe = Record<string, unknown>;

const probe = (id: number, extra: Probe = {}): Probe => ({
  id,
  country_code: "ES",
  asn_v4: 3352,
  status_name: "Connected",
  latitude: 40.4,
  longitude: -3.7,
  ...extra,
});

const archive = (objects: unknown[]): unknown => ({ meta: {}, objects });

function ok(result: AdapterResult<DeviceWitness>): {
  witness: DeviceWitness;
  skipReport: Extract<AdapterResult<DeviceWitness>, { ok: true }>["skipReport"];
} {
  if (!result.ok) throw new Error(`expected success, got ${result.error.code}`);
  return result;
}

function parsedArchive(objects: unknown[]): DeviceWitness {
  return ok(parseProbeArchive(archive(objects))).witness;
}

const rec = (
  timestamp: number,
  prb_id: number,
  event: string,
  asn: number | null = 3352,
): Record<string, unknown> => ({ timestamp, prb_id, event, asn });

function expectNoSkipGap(report: { read: number; kept: number; skipped: number }): void {
  expect(report.read).toBe(report.kept + report.skipped);
}

describe("parseProbeArchive", () => {
  it("counts only Connected probes in Population.count and lists every kept probe", () => {
    const w = parsedArchive([
      probe(1),
      probe(2, { status_name: "Disconnected" }),
      probe(3, { status_name: "Abandoned" }),
      probe(4, { country_code: "PT" }),
    ]);
    expect(w.populations.map((p) => [p.zone, p.count, p.devices.length])).toEqual([
      ["ES", 1, 3],
      ["PT", 1, 1],
    ]);
    expect(w.events).toEqual([]);
  });

  it("upper-cases the zone and keeps lat, lon and null network unaltered", () => {
    const w = parsedArchive([
      probe(7, { country_code: "es", asn_v4: null, latitude: 1.25, longitude: -2.5 }),
    ]);
    const device = w.populations[0]?.devices[0];
    expect(w.populations[0]?.zone).toBe("ES");
    expect(device).toMatchObject({
      deviceId: "7",
      zone: "ES",
      network: null,
      lat: 1.25,
      lon: -2.5,
    });
  });

  it("keeps a Connected probe whose coordinates are absent or null, with lat and lon null", () => {
    const absent = probe(10);
    delete absent["latitude"];
    delete absent["longitude"];
    const nulled = probe(11, { latitude: null, longitude: null });
    const r = ok(parseProbeArchive(archive([probe(9), absent, nulled])));
    expect(r.skipReport).toMatchObject({ read: 3, kept: 3, skipped: 0 });
    expect(r.skipReport.byReason).toEqual({});
    const pop = r.witness.populations[0];
    expect(pop?.zone).toBe("ES");
    expect(pop?.count).toBe(3);
    expect(pop?.devices).toHaveLength(3);
    for (const id of ["10", "11"]) {
      const d = pop?.devices.find((x) => x.deviceId === id);
      expect(d).toBeDefined();
      expect(d?.lat).toBeNull();
      expect(d?.lon).toBeNull();
    }
  });

  it("skips a probe without a country under no_country", () => {
    const r = ok(
      parseProbeArchive(
        archive([
          probe(1),
          probe(2, { country_code: null }),
          probe(3, { country_code: undefined }),
          probe(4, { country_code: "" }),
        ]),
      ),
    );
    expect(r.skipReport.byReason["no_country"]).toBe(3);
    expect(r.skipReport).toMatchObject({ read: 4, kept: 1, skipped: 3 });
    expect(r.witness.populations).toHaveLength(1);
  });

  it("keeps the first of a repeated id and counts the rest as duplicate_device", () => {
    const r = ok(
      parseProbeArchive(
        archive([
          probe(1, { asn_v4: 111 }),
          probe(1, { asn_v4: 222, country_code: "FR" }),
          probe(1),
        ]),
      ),
    );
    expect(r.skipReport.byReason["duplicate_device"]).toBe(2);
    expect(r.witness.populations).toHaveLength(1);
    expect(r.witness.populations[0]?.devices).toHaveLength(1);
    expect(r.witness.populations[0]?.devices[0]?.network).toBe(111);
    expectNoSkipGap(r.skipReport);
  });

  it("skips malformed probe objects under bad_probe", () => {
    const r = ok(
      parseProbeArchive(
        archive([
          probe(1),
          "nope",
          { id: "x" },
          probe(2, { latitude: "x" }),
          probe(3, { longitude: "y" }),
        ]),
      ),
    );
    expect(r.skipReport.byReason["bad_probe"]).toBe(4);
    expect(r.skipReport).toMatchObject({ read: 5, kept: 1, skipped: 4 });
  });

  it("satisfies read = kept + skipped and byReason sums to skipped on mixed input", () => {
    const r = ok(
      parseProbeArchive(
        archive([probe(1), probe(1), probe(2, { country_code: null }), 5, probe(3)]),
      ),
    );
    expectNoSkipGap(r.skipReport);
    const sum = Object.values(r.skipReport.byReason).reduce((a, b) => a + b, 0);
    expect(sum).toBe(r.skipReport.skipped);
  });

  it("accepts the archive as JSON text", () => {
    const r = ok(parseProbeArchive(JSON.stringify(archive([probe(1)]))));
    expect(r.witness.populations[0]?.count).toBe(1);
  });

  it("returns malformed for text cut before its end and for non-JSON text", () => {
    const text = JSON.stringify(archive([probe(1), probe(2)]));
    const cut = parseProbeArchive(text.slice(0, text.length - 5));
    const junk = parseProbeArchive("<html>not json</html>");
    for (const r of [cut, junk]) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("malformed");
      expect(r).not.toHaveProperty("witness");
    }
  });

  it("returns unexpected_shape for a wrong top-level shape", () => {
    for (const input of [{ meta: {} }, { meta: {}, objects: {} }, [], null, 42, "[]"]) {
      const r = parseProbeArchive(input);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("unexpected_shape");
    }
  });
});

describe("parseConnections", () => {
  const probes = parsedArchive([probe(1), probe(2, { country_code: "pt" }), probe(3)]);

  it("maps disconnect to down and connect to up, taking the zone from the probe", () => {
    const r = ok(parseConnections([rec(100, 1, "disconnect"), rec(200, 2, "connect")], probes));
    expect(r.witness.events).toEqual([
      { t: 100, deviceId: "1", zone: "ES", network: 3352, kind: "down" },
      { t: 200, deviceId: "2", zone: "PT", network: 3352, kind: "up" },
    ]);
    expect(r.witness.populations).toEqual([]);
    expect(r.skipReport).toMatchObject({ read: 2, kept: 2, skipped: 0 });
  });

  it("keeps a null asn as null and does not fill it from the archive", () => {
    const r = ok(
      parseConnections([rec(100, 1, "disconnect", null), rec(110, 1, "connect", null)], probes),
    );
    expect(r.witness.events.map((e) => e.network)).toEqual([null, null]);
    // The archive says AS3352 for probe 1; the event must not inherit it.
    expect(probes.populations[0]?.devices[0]?.network).toBe(3352);
  });

  it("keeps every down record of one probe as its own event", () => {
    const r = ok(
      parseConnections(
        [rec(300, 1, "disconnect"), rec(100, 1, "disconnect"), rec(200, 1, "disconnect")],
        probes,
      ),
    );
    expect(r.witness.events.map((e) => [e.t, e.kind])).toEqual([
      [100, "down"],
      [200, "down"],
      [300, "down"],
    ]);
  });

  it("sorts by t, then deviceId, then kind, whatever the input order", () => {
    const records = [
      rec(100, 3, "connect"),
      rec(100, 1, "disconnect"),
      rec(50, 2, "connect"),
      rec(100, 1, "connect"),
    ];
    const a = ok(parseConnections(records, probes)).witness.events;
    const b = ok(parseConnections([...records].reverse(), probes)).witness.events;
    expect(a).toEqual(b);
    expect(a.map((e) => [e.t, e.deviceId, e.kind])).toEqual([
      [50, "2", "up"],
      [100, "1", "down"],
      [100, "1", "up"],
      [100, "3", "up"],
    ]);
  });

  it("skips a record for a probe not in the archive under unknown_probe", () => {
    const r = ok(parseConnections([rec(1, 1, "connect"), rec(2, 99, "disconnect")], probes));
    expect(r.skipReport.byReason["unknown_probe"]).toBe(1);
    expect(r.witness.events).toHaveLength(1);
    expectNoSkipGap(r.skipReport);
  });

  it("skips a probe that the archive dropped for lack of a country under unknown_probe", () => {
    const withGap = parsedArchive([probe(1), probe(5, { country_code: null })]);
    const r = ok(parseConnections([rec(1, 5, "disconnect")], withGap));
    expect(r.skipReport.byReason["unknown_probe"]).toBe(1);
    expect(r.witness.events).toEqual([]);
  });

  it("skips another event value under unknown_event, never emitting a down", () => {
    const r = ok(
      parseConnections([rec(1, 1, "reboot"), rec(2, 1, "DISCONNECT"), rec(3, 1, "")], probes),
    );
    expect(r.skipReport.byReason["unknown_event"]).toBe(3);
    expect(r.witness.events).toEqual([]);
  });

  it("skips records of the wrong shape under bad_record", () => {
    const r = ok(
      parseConnections(
        [
          rec(1, 1, "connect"),
          null,
          "x",
          { timestamp: "1", prb_id: 1, event: "connect", asn: null },
          { timestamp: 1, prb_id: 1, event: "connect" },
        ],
        probes,
      ),
    );
    expect(r.skipReport.byReason["bad_record"]).toBe(4);
    expect(r.skipReport).toMatchObject({ read: 5, kept: 1, skipped: 4 });
  });

  it("reports read = kept + skipped and events + skipped = records read on mixed input", () => {
    const log = [
      rec(1, 1, "disconnect"),
      rec(2, 99, "disconnect"),
      rec(3, 1, "other"),
      42,
      rec(4, 2, "connect"),
    ];
    const r = ok(parseConnections(log, probes));
    expectNoSkipGap(r.skipReport);
    expect(r.skipReport.read).toBe(log.length);
    expect(r.witness.events.length + r.skipReport.skipped).toBe(log.length);
    const sum = Object.values(r.skipReport.byReason).reduce((a, b) => a + b, 0);
    expect(sum).toBe(r.skipReport.skipped);
  });

  it("accepts the log as JSON text", () => {
    const r = ok(parseConnections(JSON.stringify([rec(1, 1, "disconnect")]), probes));
    expect(r.witness.events).toHaveLength(1);
  });

  it("returns malformed with no events for text cut before its end and non-JSON text", () => {
    const text = JSON.stringify([rec(1, 1, "disconnect"), rec(2, 1, "connect")]);
    for (const input of [text.slice(0, text.length - 4), "not json at all", ""]) {
      const r = parseConnections(input, probes);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("malformed");
      expect(r).not.toHaveProperty("witness");
    }
  });

  it("returns unexpected_shape with no events when the log is not an array", () => {
    for (const input of [{}, { objects: [] }, 7, null, "{}"]) {
      const r = parseConnections(input, probes);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("unexpected_shape");
      expect(r).not.toHaveProperty("witness");
    }
  });
});
