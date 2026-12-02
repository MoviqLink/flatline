import fc from "fast-check";
import { describe, it } from "vitest";
import { parseSignals } from "./ioda/adapter.js";
import { parseConnections, parseProbeArchive } from "./ripe-atlas/adapter.js";
import { parseCountryRoutingStats } from "./ripestat/adapter.js";
import {
  connectionRecordArb,
  iodaSeriesArb,
  probeArb,
  ripestatItemArb,
  smallZoneArb,
} from "./test-support/generators.js";
import type { AdapterResult, DeviceWitness, LevelWitness, SkipReport } from "./types.js";

const RUNS = { numRuns: 100 };

/** Mix valid items with arbitrary junk, so every skip path is reachable. */
function noisy<T>(valid: fc.Arbitrary<T>, maxLength: number): fc.Arbitrary<unknown[]> {
  return fc.array(fc.oneof({ weight: 3, arbitrary: valid }, fc.anything()), { maxLength });
}

/** Series with broken headers or nested values, next to valid ones. */
const dirtyIodaSeriesArb: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 3, arbitrary: iodaSeriesArb },
  iodaSeriesArb.map((s) => ({ ...s, step: 0 })),
  iodaSeriesArb.map((s) => ({ ...s, from: "x" })),
  iodaSeriesArb.map((s) => ({ ...s, values: [...s.values, [1, 2], { a: 1 }] })),
  fc.anything(),
);

/** Stats items with broken timelines or missing counters, next to valid ones. */
const dirtyRipestatItemArb: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 3, arbitrary: ripestatItemArb },
  ripestatItemArb.map((i) => ({ ...i, timeline: [{ starttime: "not a date" }] })),
  ripestatItemArb.map((i) => ({ ...i, timeline: [] })),
  ripestatItemArb.map((i) => ({ ...i, v4_prefixes_ris: null, asns_ris: -1 })),
  fc.anything(),
);

/** `read = kept + skipped` and `skipped` is the sum of every named reason. */
function exactAccounting(report: SkipReport): boolean {
  const sum = Object.values(report.byReason).reduce((a, b) => a + b, 0);
  return (
    Number.isInteger(report.read) &&
    report.read >= 0 &&
    report.kept >= 0 &&
    report.skipped >= 0 &&
    report.read === report.kept + report.skipped &&
    report.skipped === sum &&
    Object.values(report.byReason).every((n) => Number.isInteger(n) && n > 0)
  );
}

function requireOk<W extends DeviceWitness | LevelWitness>(result: AdapterResult<W>): SkipReport {
  if (!result.ok) throw new Error(`unexpected failure: ${result.error.message}`);
  return result.skipReport;
}

describe("Property 5: skip accounting is exact", () => {
  // Feature: witness-adapters, Property 5: Skip accounting is exact
  // **Validates: Requirements 3.5, 3.9, 10.5**
  it("parseProbeArchive: read = kept + skipped = sum of byReason", () => {
    fc.assert(
      fc.property(noisy(probeArb, 30), (objects) => {
        const report = requireOk(parseProbeArchive({ meta: {}, objects }));
        return exactAccounting(report);
      }),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 5: Skip accounting is exact
  // **Validates: Requirements 3.5, 3.9, 10.5**
  it("parseConnections: read = kept + skipped = sum of byReason", () => {
    fc.assert(
      fc.property(noisy(probeArb, 25), noisy(connectionRecordArb, 40), (objects, log) => {
        const archive = parseProbeArchive({ meta: {}, objects });
        if (!archive.ok) throw new Error("archive was rejected");
        const report = requireOk(parseConnections(log, archive.witness));
        return exactAccounting(report);
      }),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 5: Skip accounting is exact
  // **Validates: Requirements 3.5, 3.9, 10.5**
  it("parseSignals: read = kept + skipped = sum of byReason", () => {
    fc.assert(
      fc.property(
        fc.array(fc.oneof(dirtyIodaSeriesArb, fc.array(dirtyIodaSeriesArb, { maxLength: 3 })), {
          maxLength: 6,
        }),
        smallZoneArb,
        (data, zone) => {
          const report = requireOk(parseSignals({ type: "signals", error: null, data }, zone));
          return exactAccounting(report);
        },
      ),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 5: Skip accounting is exact
  // **Validates: Requirements 3.5, 3.9, 10.5**
  it("parseCountryRoutingStats: read = kept + skipped = sum of byReason", () => {
    fc.assert(
      fc.property(
        fc.array(dirtyRipestatItemArb, { maxLength: 15 }),
        smallZoneArb,
        (stats, zone) => {
          const report = requireOk(
            parseCountryRoutingStats({ status: "ok", data: { stats } }, zone),
          );
          return exactAccounting(report);
        },
      ),
      RUNS,
    );
  });
});
