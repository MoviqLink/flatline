import { describe, expect, it } from "vitest";
import { parseSignals } from "./adapter.js";
import type { AdapterResult, LevelWitness } from "../types.js";

const FROM = 1_700_000_000;
const STEP = 300;

const series = (datasource: string, values: unknown[], extra: Record<string, unknown> = {}) => ({
  datasource,
  from: FROM,
  step: STEP,
  until: FROM + STEP * values.length,
  values,
  ...extra,
});

const envelope = (data: unknown[], error: unknown = null) => ({
  type: "signal",
  metadata: { requestedEntities: ["ES"] },
  perf: { ms: 12 },
  copyright: "example",
  error,
  data,
});

function ok(result: AdapterResult<LevelWitness>) {
  if (!result.ok) throw new Error(`expected success, got ${result.error.code}`);
  return result;
}

describe("parseSignals (ioda)", () => {
  it("reads a flat data array of series", () => {
    const r = ok(parseSignals(envelope([series("ping-slash24", [10, 9, 8])]), "ES"));
    expect(r.witness.kind).toBe("level");
    expect(r.witness.series).toEqual([
      {
        kind: "regular",
        zone: "ES",
        signal: "ping-slash24",
        from: FROM,
        step: STEP,
        values: [10, 9, 8],
      },
    ]);
    expect(r.skipReport).toEqual({ read: 1, kept: 1, skipped: 0, byReason: {} });
  });

  it("flattens a data item that is a list of series, keeping input order", () => {
    const r = ok(
      parseSignals(
        envelope([
          [series("bgp", [1, 2]), series("ping-slash24", [3, 4])],
          series("merit-nt", [5]),
        ]),
        "PT",
      ),
    );
    expect(r.witness.series.map((s) => s.signal)).toEqual(["bgp", "ping-slash24", "merit-nt"]);
    expect(r.witness.series.every((s) => s.zone === "PT")).toBe(true);
    expect(r.skipReport.kept).toBe(3);
  });

  it("skips a series with nested values and counts it", () => {
    const r = ok(
      parseSignals(
        envelope([
          series("ping-slash24", [1, 2]),
          series("gtr", [[1, 2], { a: 1 }]),
          series("bgp", [3]),
        ]),
        "ES",
      ),
    );
    expect(r.witness.series.map((s) => s.signal)).toEqual(["ping-slash24", "bgp"]);
    expect(r.skipReport.byReason).toEqual({ nested_values: 1 });
  });

  it("skips a series with a bad header and counts it", () => {
    const badStep = { datasource: "bgp", from: FROM, step: 0, values: [1] };
    const noFrom = { datasource: "bgp", step: STEP, values: [1] };
    const r = ok(parseSignals(envelope([badStep, noFrom, series("bgp", [2])]), "ES"));
    expect(r.witness.series).toHaveLength(1);
    expect(r.skipReport.byReason).toEqual({ bad_series_header: 2 });
  });

  it("keeps null values in place", () => {
    const r = ok(parseSignals(envelope([series("bgp", [5, null, 0, null])]), "ES"));
    expect(r.witness.series[0]).toMatchObject({ values: [5, null, 0, null] });
  });

  it("keeps two series with the same datasource in input order", () => {
    const r = ok(parseSignals(envelope([series("bgp", [1]), series("bgp", [2])]), "ES"));
    expect(r.witness.series.map((s) => (s as { values: unknown }).values)).toEqual([[1], [2]]);
  });

  it("returns a series whose datasource is not in the registry", () => {
    const r = ok(parseSignals(envelope([series("mystery-signal", [1])]), "ES"));
    expect(r.witness.series[0]?.signal).toBe("mystery-signal");
  });

  it("copies only the figures, not metadata, perf or copyright", () => {
    const r = ok(
      parseSignals(
        envelope([series("bgp", [1], { subtype: "x", nativeStep: 60, entity: "ES" })]),
        "ES",
      ),
    );
    const json = JSON.stringify(r);
    for (const word of [
      "metadata",
      "perf",
      "copyright",
      "subtype",
      "nativeStep",
      "entity",
      "until",
    ]) {
      expect(json).not.toContain(word);
    }
    expect(Object.keys(r.witness.series[0] ?? {}).sort()).toEqual(
      ["from", "kind", "signal", "step", "values", "zone"].sort(),
    );
  });

  it("keeps skip arithmetic: read = kept + skipped = sum of byReason", () => {
    const r = ok(
      parseSignals(
        envelope([
          series("a", [1]),
          [series("b", [[1]]), series("c", [2])],
          { datasource: "d", from: "x", step: 1, values: [] },
          series("e", [{}]),
        ]),
        "ES",
      ),
    );
    const { read, kept, skipped, byReason } = r.skipReport;
    expect(kept).toBe(2);
    expect(skipped).toBe(3);
    expect(read).toBe(kept + skipped);
    expect(Object.values(byReason).reduce((a, b) => a + b, 0)).toBe(skipped);
    expect(byReason).toEqual({ nested_values: 2, bad_series_header: 1 });
  });

  it("accepts the payload as text", () => {
    const r = ok(parseSignals(JSON.stringify(envelope([series("bgp", [1, null])])), "ES"));
    expect(r.witness.series).toHaveLength(1);
  });

  describe("errors", () => {
    it("returns source_error when error is not null, before reading series", () => {
      const r = parseSignals(envelope([series("bgp", [1])], "upstream failure"), "ES");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("source_error");
      expect("witness" in r).toBe(false);
    });

    it("returns source_error even when data is full of unreadable items", () => {
      const r = parseSignals(envelope([42, "x"], { code: 500 }), "ES");
      if (r.ok) throw new Error("expected failure");
      expect(r.error.code).toBe("source_error");
    });

    it.each([
      ["missing data", { error: null }],
      ["data not an array", { data: {}, error: null }],
      ["missing error key", { data: [] }],
      ["array body", []],
      ["null body", null],
      ["number body", 7],
    ])("returns unexpected_shape for %s", (_name, body) => {
      const r = parseSignals(body, "ES");
      if (r.ok) throw new Error("expected failure");
      expect(r.error.code).toBe("unexpected_shape");
    });

    it("returns malformed for text cut before its end", () => {
      const text = JSON.stringify(envelope([series("bgp", [1, 2, 3])]));
      const r = parseSignals(text.slice(0, Math.floor(text.length / 2)), "ES");
      if (r.ok) throw new Error("expected failure");
      expect(r.error.code).toBe("malformed");
    });

    it.each(["", "not json at all", "<html></html>"])(
      "returns malformed for non-JSON text %j",
      (text) => {
        const r = parseSignals(text, "ES");
        if (r.ok) throw new Error("expected failure");
        expect(r.error.code).toBe("malformed");
      },
    );

    it("carries no witness data or skip report on any error", () => {
      const failures = [
        parseSignals(envelope([series("bgp", [1])], "boom"), "ES"),
        parseSignals({ nope: true }, "ES"),
        parseSignals("{", "ES"),
      ];
      for (const r of failures) {
        expect(r.ok).toBe(false);
        expect(Object.keys(r).sort()).toEqual(["error", "ok"]);
        if (!r.ok) expect(Object.keys(r.error).sort()).toEqual(["code", "message"]);
      }
    });
  });
});
