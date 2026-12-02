import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { connectionLogArb, probeArchiveArb } from "../test-support/generators.js";
import { parseConnections, parseProbeArchive } from "./adapter.js";

const RUNS = { numRuns: 100 };

describe("Property 3: event count never exceeds records read", () => {
  // Feature: witness-adapters, Property 3: Event count never exceeds records read
  // **Validates: Requirements 5.8, 5.9, 10.3**
  it("events.length <= read and events.length === read - skipped", () => {
    fc.assert(
      fc.property(probeArchiveArb, connectionLogArb, (archive, log) => {
        const probes = parseProbeArchive(archive);
        if (!probes.ok) throw new Error("a valid probe archive must parse");
        const result = parseConnections(log, probes.witness);
        if (!result.ok) throw new Error("a valid connection log must parse");
        const { read, skipped } = result.skipReport;
        expect(result.witness.events.length).toBeLessThanOrEqual(read);
        expect(result.witness.events.length).toBe(read - skipped);
        expect(read).toBe(log.length);
      }),
      RUNS,
    );
  });
});
