import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseSignals } from "./ioda/adapter.js";
import { parseConnections, parseProbeArchive } from "./ripe-atlas/adapter.js";
import { parseCountryRoutingStats } from "./ripestat/adapter.js";
import {
  connectionLogArb,
  iodaResponseArb,
  probeArchiveArb,
  ripestatResponseArb,
  smallZoneArb,
} from "./test-support/generators.js";
import type { AdapterErrorCode, AdapterResult, DeviceWitness, LevelWitness } from "./types.js";

const RUNS = { numRuns: 100 };

const WITNESS_KEYS = ["witness", "events", "populations", "series", "skipReport"];

/** Records the code of every failure and checks it carries only `ok` and `error`. */
function checkFailure(
  result: AdapterResult<DeviceWitness | LevelWitness>,
  seen: Set<AdapterErrorCode>,
): void {
  if (result.ok) return;
  seen.add(result.error.code);
  expect(Object.keys(result).sort()).toEqual(["error", "ok"]);
  for (const key of WITNESS_KEYS) expect(key in result).toBe(false);
  expect(Object.keys(result.error).sort()).toEqual(["code", "message"]);
}

/** A strict, non-empty-or-empty prefix of the JSON text: always cut before its end. */
function cutArb(value: unknown): fc.Arbitrary<string> {
  const text = JSON.stringify(value);
  return fc.integer({ min: 0, max: Math.max(0, text.length - 1) }).map((n) => text.slice(0, n));
}

const anyInputArb: fc.Arbitrary<unknown> = fc.oneof(
  fc.anything(),
  fc.jsonValue(),
  fc.string(),
  fc.json(),
);

const archiveWitness = (() => {
  const parsed = parseProbeArchive({
    meta: { total_count: 1 },
    objects: [
      {
        id: 1,
        country_code: "ES",
        asn_v4: 1,
        status_name: "Connected",
        is_anchor: false,
        latitude: 0,
        longitude: 0,
      },
    ],
  });
  if (!parsed.ok) throw new Error("fixture archive rejected");
  return parsed.witness;
})();

describe("Property 9: error results carry no partial witness data", () => {
  const seen = new Set<AdapterErrorCode>();

  // Feature: witness-adapters, Property 9: Error results carry no partial witness data
  // **Validates: Requirements 3.7, 3.8**
  it("parseProbeArchive failures carry only ok and error", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          anyInputArb,
          probeArchiveArb.chain((a) => cutArb(a)),
        ),
        (input) => {
          checkFailure(parseProbeArchive(input), seen);
        },
      ),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 9: Error results carry no partial witness data
  // **Validates: Requirements 3.7, 3.8**
  it("parseConnections failures carry only ok and error", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          anyInputArb,
          connectionLogArb.chain((l) => cutArb(l)),
        ),
        (input) => {
          checkFailure(parseConnections(input, archiveWitness), seen);
        },
      ),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 9: Error results carry no partial witness data
  // **Validates: Requirements 3.7, 3.8**
  it("parseSignals failures carry only ok and error", () => {
    const withError = fc
      .tuple(iodaResponseArb, fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.object()))
      .map(([response, error]) => ({ ...response, error }));
    fc.assert(
      fc.property(
        fc.oneof(
          anyInputArb,
          iodaResponseArb.chain((r) => cutArb(r)),
          withError,
          withError.map((r) => JSON.stringify(r)),
        ),
        smallZoneArb,
        (input, zone) => {
          checkFailure(parseSignals(input, zone), seen);
        },
      ),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 9: Error results carry no partial witness data
  // **Validates: Requirements 3.7, 3.8**
  it("parseCountryRoutingStats failures carry only ok and error", () => {
    const badStatus = fc
      .tuple(
        ripestatResponseArb,
        fc.oneof(
          fc.string().filter((s) => s !== "ok"),
          fc.integer(),
          fc.constant(null),
        ),
      )
      .map(([response, status]) => ({ ...response, status }));
    fc.assert(
      fc.property(
        fc.oneof(
          anyInputArb,
          ripestatResponseArb.chain((r) => cutArb(r)),
          badStatus,
          badStatus.map((r) => JSON.stringify(r)),
        ),
        smallZoneArb,
        (input, zone) => {
          checkFailure(parseCountryRoutingStats(input, zone), seen);
        },
      ),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 9: Error results carry no partial witness data
  // **Validates: Requirements 3.7, 3.8**
  it("the generators reach all three error codes", () => {
    expect([...seen].sort()).toEqual(["malformed", "source_error", "unexpected_shape"]);
  });
});
