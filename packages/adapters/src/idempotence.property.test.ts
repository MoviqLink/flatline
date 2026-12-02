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

const RUNS = { numRuns: 100 };

/** Input as parsed JSON or as its text form, so both input paths are covered. */
function asInput<T>(value: T, asText: boolean): unknown {
  return asText ? JSON.stringify(value) : value;
}

describe("Property 8: idempotence", () => {
  // Feature: witness-adapters, Property 8: Idempotence
  // **Validates: Requirements 2.5, 10.8**
  it("parseProbeArchive: two calls give deeply equal results and leave the input unchanged", () => {
    fc.assert(
      fc.property(probeArchiveArb, fc.boolean(), (archive, asText) => {
        const input = asInput(archive, asText);
        const before = structuredClone(input);
        const first = parseProbeArchive(input);
        const second = parseProbeArchive(input);
        expect(second).toEqual(first);
        expect(input).toEqual(before);
      }),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 8: Idempotence
  // **Validates: Requirements 2.5, 10.8**
  it("parseConnections: two calls give deeply equal results and leave both inputs unchanged", () => {
    fc.assert(
      fc.property(probeArchiveArb, connectionLogArb, fc.boolean(), (archive, log, asText) => {
        const parsed = parseProbeArchive(archive);
        if (!parsed.ok) throw new Error("archive was rejected");
        const population = parsed.witness;
        const input = asInput(log, asText);
        const inputBefore = structuredClone(input);
        const populationBefore = structuredClone(population);
        const first = parseConnections(input, population);
        const second = parseConnections(input, population);
        expect(second).toEqual(first);
        expect(input).toEqual(inputBefore);
        expect(population).toEqual(populationBefore);
      }),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 8: Idempotence
  // **Validates: Requirements 2.5, 10.8**
  it("parseSignals: two calls give deeply equal results and leave the input unchanged", () => {
    fc.assert(
      fc.property(iodaResponseArb, smallZoneArb, fc.boolean(), (response, zone, asText) => {
        const input = asInput(response, asText);
        const before = structuredClone(input);
        const first = parseSignals(input, zone);
        const second = parseSignals(input, zone);
        expect(second).toEqual(first);
        expect(input).toEqual(before);
      }),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 8: Idempotence
  // **Validates: Requirements 2.5, 10.8**
  it("parseCountryRoutingStats: two calls give deeply equal results and leave the input unchanged", () => {
    fc.assert(
      fc.property(ripestatResponseArb, smallZoneArb, fc.boolean(), (response, zone, asText) => {
        const input = asInput(response, asText);
        const before = structuredClone(input);
        const first = parseCountryRoutingStats(input, zone);
        const second = parseCountryRoutingStats(input, zone);
        expect(second).toEqual(first);
        expect(input).toEqual(before);
      }),
      RUNS,
    );
  });
});
