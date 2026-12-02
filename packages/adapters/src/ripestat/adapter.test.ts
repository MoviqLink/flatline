import { describe, expect, it } from "vitest";
import { parseCountryRoutingStats } from "./adapter.js";
import type { AdapterResult, LevelWitness } from "../types.js";

const utc = (iso: string): number =>
  Date.UTC(
    Number(iso.slice(0, 4)),
    Number(iso.slice(5, 7)) - 1,
    Number(iso.slice(8, 10)),
    Number(iso.slice(11, 13)),
    Number(iso.slice(14, 16)),
    Number(iso.slice(17, 19)),
  ) / 1000;

const item = (starttime: string, v4: number | null, v6: number | null, asns: number | null) => ({
  timeline: [{ starttime, endtime: "2025-04-28T23:59:59" }],
  v4_prefixes_ris: v4,
  v6_prefixes_ris: v6,
  asns_ris: asns,
});

const response = (stats: unknown[], status = "ok") => ({
  status,
  data: { stats, resource: "ES", extra: "not copied" },
  query_id: "abc",
  see_also: [],
});

function ok(result: AdapterResult<LevelWitness>) {
  if (!result.ok) throw new Error(`expected success, got ${result.error.code}`);
  return result;
}

function points(result: AdapterResult<LevelWitness>, signal: string) {
  const s = ok(result).witness.series.find((x) => x.signal === signal);
  if (!s || s.kind !== "irregular") throw new Error(`no irregular series ${signal}`);
  return s.points;
}

describe("parseCountryRoutingStats", () => {
  it("returns the three series for a valid response", () => {
    const r = ok(
      parseCountryRoutingStats(response([item("2025-04-28T08:00:00", 100, 20, 5)]), "ES"),
    );
    expect(r.witness.kind).toBe("level");
    expect(r.witness.series.map((s) => s.signal)).toEqual([
      "v4_prefixes_ris",
      "v6_prefixes_ris",
      "asns_ris",
    ]);
    for (const s of r.witness.series) {
      expect(s.kind).toBe("irregular");
      expect(s.zone).toBe("ES");
    }
    const t = utc("2025-04-28T08:00:00");
    expect(points(r, "v4_prefixes_ris")).toEqual([{ t, value: 100 }]);
    expect(points(r, "v6_prefixes_ris")).toEqual([{ t, value: 20 }]);
    expect(points(r, "asns_ris")).toEqual([{ t, value: 5 }]);
    expect(r.skipReport).toEqual({ read: 3, kept: 3, skipped: 0, byReason: {} });
  });

  it("upper-cases the zone", () => {
    const r = ok(parseCountryRoutingStats(response([item("2025-04-28T08:00:00", 1, 1, 1)]), "es"));
    expect(r.witness.series.every((s) => s.zone === "ES")).toBe(true);
  });

  it("reads a date-time without offset as UTC and honours an explicit offset", () => {
    const naive = parseCountryRoutingStats(response([item("2025-04-28T08:00:00", 1, 1, 1)]), "ES");
    expect(points(naive, "v4_prefixes_ris")[0]?.t).toBe(1745827200);
    const z = parseCountryRoutingStats(response([item("2025-04-28T08:00:00Z", 1, 1, 1)]), "ES");
    expect(points(z, "v4_prefixes_ris")[0]?.t).toBe(1745827200);
    const plus2 = parseCountryRoutingStats(
      response([item("2025-04-28T10:00:00+02:00", 1, 1, 1)]),
      "ES",
    );
    expect(points(plus2, "v4_prefixes_ris")[0]?.t).toBe(1745827200);
  });

  it("leaves out -1 and null per counter without affecting the others", () => {
    const r = ok(
      parseCountryRoutingStats(response([item("2025-04-28T08:00:00", -1, null, 5)]), "ES"),
    );
    expect(points(r, "v4_prefixes_ris")).toEqual([]);
    expect(points(r, "v6_prefixes_ris")).toEqual([]);
    expect(points(r, "asns_ris")).toEqual([{ t: 1745827200, value: 5 }]);
    expect(r.skipReport.byReason).toEqual({ no_value: 2 });
  });

  it("keeps 0 as a real value", () => {
    const r = parseCountryRoutingStats(response([item("2025-04-28T08:00:00", 0, 0, 0)]), "ES");
    expect(points(r, "v4_prefixes_ris")).toEqual([{ t: 1745827200, value: 0 }]);
  });

  it("sorts irregular, unsorted points by time", () => {
    const r = parseCountryRoutingStats(
      response([
        item("2025-04-28T08:20:00", 3, 3, 3),
        item("2025-04-28T08:00:00", 1, 1, 1),
        item("2025-04-28T08:07:00", 2, 2, 2),
      ]),
      "ES",
    );
    const p = points(r, "v4_prefixes_ris");
    expect(p.map((x) => x.value)).toEqual([1, 2, 3]);
    expect(p.map((x) => x.t)).toEqual([...p.map((x) => x.t)].sort((a, b) => a - b));
  });

  it("gives at most one point per series for a single item", () => {
    const r = ok(parseCountryRoutingStats(response([item("2025-04-28T08:00:00", 7, 8, 9)]), "ES"));
    expect(r.witness.series.every((s) => s.kind === "irregular" && s.points.length === 1)).toBe(
      true,
    );
  });

  it("returns three empty series for an empty stats list", () => {
    const r = ok(parseCountryRoutingStats(response([]), "ES"));
    expect(r.witness.series).toHaveLength(3);
    expect(r.skipReport).toEqual({ read: 0, kept: 0, skipped: 0, byReason: {} });
  });

  it("skips items with no, empty or invalid timeline under bad_timeline", () => {
    const r = ok(
      parseCountryRoutingStats(
        response([
          { v4_prefixes_ris: 1, v6_prefixes_ris: 1, asns_ris: 1 },
          { timeline: [], v4_prefixes_ris: 1, v6_prefixes_ris: 1, asns_ris: 1 },
          item("not-a-date", 1, 1, 1),
          item("2025-13-45T99:00:00", 1, 1, 1),
          "garbage",
          item("2025-04-28T08:00:00", 1, 1, 1),
        ]),
        "ES",
      ),
    );
    expect(r.skipReport.byReason).toEqual({ bad_timeline: 5 });
    expect(points(r, "v4_prefixes_ris")).toHaveLength(1);
  });

  it("accounts for skips as read = kept + skipped", () => {
    const r = ok(
      parseCountryRoutingStats(
        response([
          item("2025-04-28T08:00:00", 1, 2, 3), // 3 kept
          item("2025-04-28T08:05:00", -1, null, 4), // 1 kept, 2 no_value
          item("bad", 1, 2, 3), // 1 bad_timeline
        ]),
        "ES",
      ),
    );
    expect(r.skipReport).toEqual({
      read: 7,
      kept: 4,
      skipped: 3,
      byReason: { no_value: 2, bad_timeline: 1 },
    });
    const { read, kept, skipped, byReason } = r.skipReport;
    expect(read).toBe(kept + skipped);
    expect(Object.values(byReason).reduce((a, b) => a + b, 0)).toBe(skipped);
  });

  it("copies only the figures", () => {
    const r = ok(parseCountryRoutingStats(response([item("2025-04-28T08:00:00", 1, 2, 3)]), "ES"));
    const text = JSON.stringify(r.witness);
    for (const word of ["extra", "query_id", "see_also", "resource", "endtime"]) {
      expect(text).not.toContain(word);
    }
    for (const s of r.witness.series) {
      expect(Object.keys(s).sort()).toEqual(["kind", "points", "signal", "zone"]);
    }
  });

  it("reads JSON text as well as parsed JSON", () => {
    const body = response([item("2025-04-28T08:00:00", 1, 2, 3)]);
    expect(parseCountryRoutingStats(JSON.stringify(body), "ES")).toEqual(
      parseCountryRoutingStats(body, "ES"),
    );
  });

  describe("errors", () => {
    it("returns source_error when status is not ok", () => {
      const r = parseCountryRoutingStats(
        response([item("2025-04-28T08:00:00", 1, 2, 3)], "error"),
        "ES",
      );
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("source_error");
    });

    it("returns unexpected_shape for a wrong shape", () => {
      const cases: unknown[] = [
        null,
        42,
        [],
        {},
        { status: "ok" },
        { status: "ok", data: {} },
        { status: "ok", data: { stats: "x" } },
        { data: { stats: [] } },
      ];
      for (const input of cases) {
        const r = parseCountryRoutingStats(input, "ES");
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe("unexpected_shape");
      }
    });

    it("returns malformed for text cut before its end", () => {
      const text = JSON.stringify(response([item("2025-04-28T08:00:00", 1, 2, 3)]));
      const r = parseCountryRoutingStats(text.slice(0, text.length - 10), "ES");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("malformed");
    });

    it("returns malformed for non-JSON text and the empty string", () => {
      for (const text of ["<html>Bad gateway</html>", ""]) {
        const r = parseCountryRoutingStats(text, "ES");
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe("malformed");
      }
    });

    it("carries no witness data on any error", () => {
      const failures = [
        parseCountryRoutingStats(response([], "error"), "ES"),
        parseCountryRoutingStats({}, "ES"),
        parseCountryRoutingStats('{"status":', "ES"),
      ];
      for (const r of failures) {
        expect(r.ok).toBe(false);
        expect(Object.keys(r).sort()).toEqual(["error", "ok"]);
        expect(r).not.toHaveProperty("witness");
        expect(r).not.toHaveProperty("skipReport");
      }
    });
  });
});
