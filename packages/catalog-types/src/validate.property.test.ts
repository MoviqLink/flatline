import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { validateCatalogIndex, validateReplayBundle } from "./validate.js";

// Property 9: the validators never throw, and the path names the first failing field.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;

const RUNS = { numRuns: 200 };

// Top-level fields of a bundle in the validator's documented check order.
const BUNDLE_ORDER = [
  "id",
  "kind",
  "name",
  "zones",
  "zoneTimeZones",
  "timeZone",
  "bins",
  "results",
  "hindsight",
  "series",
  "beaconCells",
  "familyCounts",
  "creditLines",
  "verifiedAccount",
  "missingWitnesses",
] as const;

const INDEX_ORDER = ["generatedBy", "events"] as const;

function validBundle(): Loose {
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
    results: { ES: { "1200": { level: "none" } } },
    hindsight: { ES: { "1200": { level: "none" } } },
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

function validIndex(): Loose {
  return {
    generatedBy: { script: "s", inputs: ["i"], generatedAt: "2025-01-01T00:00:00Z" },
    events: [],
  };
}

function isResult(r: unknown): boolean {
  if (typeof r !== "object" || r === null) return false;
  const o = r as Loose;
  return o["ok"] === true ? "value" in o : o["ok"] === false && typeof o["path"] === "string";
}

describe("validators: never throw (Property 9)", () => {
  /** **Validates: Requirements 5.9** */
  it("returns a result object for any JSON value", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (v) => {
        expect(isResult(validateReplayBundle(v))).toBe(true);
        expect(isResult(validateCatalogIndex(v))).toBe(true);
      }),
      RUNS,
    );
  });

  /** **Validates: Requirements 5.9** */
  it("returns a result object for any JSON value placed in any bundle field", () => {
    fc.assert(
      fc.property(fc.constantFrom(...BUNDLE_ORDER), fc.jsonValue(), (key, v) => {
        const b = validBundle();
        b[key] = v;
        expect(isResult(validateReplayBundle(b))).toBe(true);
      }),
      RUNS,
    );
  });
});

describe("validators: first failing path (Property 9)", () => {
  /** **Validates: Requirements 5.9** */
  it("names the earliest removed bundle field in check order", () => {
    fc.assert(
      fc.property(fc.subarray([...BUNDLE_ORDER], { minLength: 1 }), (removed) => {
        const b = validBundle();
        for (const k of removed) delete b[k];
        const first = BUNDLE_ORDER.find((k) => removed.includes(k));
        const r = validateReplayBundle(b);
        expect(r).toEqual({ ok: false, path: first });
      }),
      RUNS,
    );
  });

  /** **Validates: Requirements 5.9** */
  it("names the earliest removed catalogue field in check order", () => {
    fc.assert(
      fc.property(fc.subarray([...INDEX_ORDER], { minLength: 1 }), (removed) => {
        const c = validIndex();
        for (const k of removed) delete c[k];
        const first = INDEX_ORDER.find((k) => removed.includes(k));
        expect(validateCatalogIndex(c)).toEqual({ ok: false, path: first });
      }),
      RUNS,
    );
  });

  /** **Validates: Requirements 5.9** */
  it("accepts the unmutated bundle and index", () => {
    expect(validateReplayBundle(validBundle()).ok).toBe(true);
    expect(validateCatalogIndex(validIndex()).ok).toBe(true);
  });
});
