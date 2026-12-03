import { describe, expect, it } from "vitest";
import { validateCatalogIndex, validateReplayBundle } from "./validate.js";

// Test data is mutated by path, so it is loosely typed on purpose.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;

// Hand-written minimal valid bundle, 3 bins of 300 s, two zones.
function bundle(): Loose {
  const result = { level: "none" };
  const fact = {
    value: 10,
    unit: "devices",
    sourceId: ["x"],
    observedAt: 0,
    retrievedAt: 0,
    certainty: "measured",
  };
  return {
    id: "t",
    kind: "recorded",
    name: "Iberian event (test data)",
    zones: ["ES", "PT"],
    zoneTimeZones: { ES: "Europe/Madrid", PT: "Europe/Lisbon" },
    timeZone: "Europe/Madrid",
    bins: [1200, 1500, 1800],
    results: { ES: { "1200": result }, PT: { "1500": result } },
    hindsight: { ES: { "1200": result } },
    series: {
      ES: [
        {
          family: "f",
          points: [],
          rawPoints: null,
          sourceId: ["a"],
          observedAt: 0,
          retrievedAt: 5,
          certainty: "measured",
        },
      ],
    },
    beaconCells: {
      "1200": [{ cellId: "1/1", family: "f", cellSizeKm: 100, count: 3, zone: null }],
    },
    familyCounts: { "1200": { f: { expected: fact, silent: null } } },
    creditLines: ["Credit"],
    verifiedAccount: {
      verdict: "match",
      sourceGrade: "official",
      sourceUrl: "u",
      quote: "q",
      localTime: "12:33",
      verifiedOnsetUtc: "2025-04-28T10:33:00Z",
      assumedOnsetUtc: "2025-04-28T10:33:00Z",
    },
    missingWitnesses: [],
  };
}

function pathOf(mutate: (b: Loose) => void): string | true {
  const b = bundle();
  mutate(b);
  const r = validateReplayBundle(b);
  return r.ok ? true : r.path;
}

describe("validateReplayBundle", () => {
  it("accepts a valid bundle", () => {
    expect(validateReplayBundle(bundle()).ok).toBe(true);
  });

  it("rejects a missing zoneTimeZones entry", () => {
    expect(pathOf((b) => delete b["zoneTimeZones"].PT)).toBe("zoneTimeZones.PT");
  });

  it("rejects a non-IANA zone name", () => {
    expect(pathOf((b) => (b["zoneTimeZones"].PT = "Mars/Olympus"))).toBe("zoneTimeZones.PT");
    expect(pathOf((b) => (b["timeZone"] = "nowhere"))).toBe("timeZone");
  });

  it("rejects a beacon cell without family", () => {
    expect(pathOf((b) => delete b["beaconCells"]["1200"][0].family)).toBe(
      "beaconCells.1200[0].family",
    );
  });

  it("rejects a beacon cell of 99 km and accepts 100 km", () => {
    expect(pathOf((b) => (b["beaconCells"]["1200"][0].cellSizeKm = 99))).toBe(
      "beaconCells.1200[0].cellSizeKm",
    );
    expect(pathOf((b) => (b["beaconCells"]["1200"][0].cellSizeKm = 100))).toBe(true);
  });

  it("rejects forbidden words in the name in any letter case", () => {
    expect(pathOf((b) => (b["name"] = "Iberian Blackout"))).toBe("name");
    expect(pathOf((b) => (b["name"] = "A POWER OUTAGE"))).toBe("name");
  });

  it("rejects a missing or unknown kind", () => {
    expect(pathOf((b) => delete b["kind"])).toBe("kind");
    expect(pathOf((b) => (b["kind"] = "other"))).toBe("kind");
  });

  it("rejects a series without source, retrieval time or certainty", () => {
    expect(pathOf((b) => delete b["series"].ES[0].sourceId)).toBe("series.ES[0].sourceId");
    expect(pathOf((b) => delete b["series"].ES[0].retrievedAt)).toBe("series.ES[0].retrievedAt");
    expect(pathOf((b) => delete b["series"].ES[0].certainty)).toBe("series.ES[0].certainty");
  });

  it("rejects uneven or descending bins and unknown keys", () => {
    expect(pathOf((b) => (b["bins"] = [1200, 1500, 1900]))).toBe("bins[2]");
    expect(pathOf((b) => (b["bins"] = [1500, 1200]))).toBe("bins[1]");
    expect(pathOf((b) => (b["results"].XX = {}))).toBe("results.XX");
  });

  it("returns the first failing field in check order", () => {
    expect(
      pathOf((b) => {
        delete b["kind"];
        delete b["id"];
      }),
    ).toBe("id");
  });

  it.each([null, 42, "a string", [], [[[]]], {}])("does not throw on %j", (v) => {
    expect(validateReplayBundle(v).ok).toBe(false);
    expect(validateCatalogIndex(v).ok).toBe(false);
  });

  it("does not throw on a deeply nested object", () => {
    let deep: unknown = {};
    for (let i = 0; i < 20000; i++) deep = { a: deep };
    expect(validateReplayBundle(deep).ok).toBe(false);
  });
});

function entry(): Loose {
  return {
    id: "iberia",
    name: "Iberian event",
    kind: "recorded",
    zones: ["ES"],
    zoneTimeZones: { ES: "Europe/Madrid" },
    bundlePath: "iberia.json",
    assumedOnsetUtc: "2025-04-28T10:33:00Z",
    verifiedOnsetUtc: null,
    timeZone: "Europe/Madrid",
    verdict: "no-precise-source",
    missingWitnesses: [],
    hoursAfterOnset: 3,
  };
}

const generatedBy = { script: "s", inputs: ["i"], generatedAt: "2025-01-01T00:00:00Z" };

describe("validateCatalogIndex", () => {
  it("accepts an empty events list", () => {
    expect(validateCatalogIndex({ generatedBy, events: [] }).ok).toBe(true);
  });

  it("accepts one valid entry", () => {
    expect(validateCatalogIndex({ generatedBy, events: [entry()] }).ok).toBe(true);
  });

  it("rejects a forbidden word in an entry name", () => {
    const r = validateCatalogIndex({ generatedBy, events: [{ ...entry(), name: "Big Blackout" }] });
    expect(r).toEqual({ ok: false, path: "events[0].name" });
  });

  it("rejects a missing zone time zone", () => {
    const r = validateCatalogIndex({ generatedBy, events: [{ ...entry(), zoneTimeZones: {} }] });
    expect(r).toEqual({ ok: false, path: "events[0].zoneTimeZones.ES" });
  });
});
