import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sensorArchiveArb } from "../test-support/heartbeat.generators.js";
import { parseSensorArchive } from "./adapter.js";

const RUNS = { numRuns: 100 };

describe("sensor-community Property 1: heartbeat confluence", () => {
  // Feature: field-witnesses, Property 1: Heartbeat confluence
  // **Validates: Requirements 1.6, 2.11, 12.1**
  it("any permutation of the reports gives a deeply equal result", () => {
    fc.assert(
      fc.property(sensorArchiveArb, fc.boolean(), ({ sensors, reports }, asText) => {
        const wrap = (v: unknown): unknown => (asText ? JSON.stringify(v) : v);
        const a = parseSensorArchive(wrap(sensors), wrap(reports.original));
        const b = parseSensorArchive(wrap(sensors), wrap(reports.permuted));
        expect(b).toEqual(a);
      }),
      RUNS,
    );
  });
});

describe("sensor-community Property 2: heartbeat output invariant", () => {
  // Feature: field-witnesses, Property 2: Heartbeat output invariant
  // **Validates: Requirements 1.2, 1.7, 3.1, 3.2, 12.2**
  it("every report names a listed device and every device has a valid zone", () => {
    const ZONE = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;
    let accepted = 0;
    fc.assert(
      fc.property(sensorArchiveArb, fc.boolean(), ({ sensors, reports }, asText) => {
        const wrap = (v: unknown): unknown => (asText ? JSON.stringify(v) : v);
        const result = parseSensorArchive(wrap(sensors), wrap(reports.original));
        if (!result.ok) return;
        accepted += 1;
        const ids = new Set(result.witness.devices.map((d) => d.deviceId));
        for (const r of result.witness.reports) expect(ids.has(r.deviceId)).toBe(true);
        for (const d of result.witness.devices) {
          expect(d.zone).not.toBe("");
          expect(d.zone).toMatch(ZONE);
        }
      }),
      RUNS,
    );
    expect(accepted).toBeGreaterThan(0);
  });
});
