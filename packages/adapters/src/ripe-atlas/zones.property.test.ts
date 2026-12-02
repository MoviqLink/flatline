import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { connectionLogArb, networkArb, smallZoneArb } from "../test-support/generators.js";
import { parseConnections, parseProbeArchive } from "./adapter.js";

const ALPHA2 = /^[A-Z]{2}$/;

/** Country codes as a messy archive may hold them. */
const messyCountryArb: fc.Arbitrary<string | null> = fc.oneof(
  { weight: 4, arbitrary: smallZoneArb },
  { weight: 2, arbitrary: smallZoneArb.map((z) => z.toLowerCase()) },
  { weight: 1, arbitrary: fc.constantFrom("Es", "pT", "ESP", "usa", "E", "", " ", "E1", "12") },
  { weight: 1, arbitrary: fc.string({ maxLength: 4 }) },
  { weight: 1, arbitrary: fc.constant(null) },
);

const messyProbeArb = fc.record({
  id: fc.integer({ min: 1, max: 60 }),
  country_code: messyCountryArb,
  asn_v4: networkArb,
  status_name: fc.constantFrom("Connected", "Disconnected", "Abandoned"),
  is_anchor: fc.boolean(),
  latitude: fc.option(fc.double({ min: -90, max: 90, noNaN: true }), { nil: null }),
  longitude: fc.option(fc.double({ min: -180, max: 180, noNaN: true }), { nil: null }),
});

const messyArchiveArb = fc
  .array(messyProbeArb, { maxLength: 25 })
  .map((objects) => ({ meta: { total_count: objects.length }, objects }));

describe("ripe-atlas zones", () => {
  // Feature: witness-adapters, Property 4: Every output zone is a known, valid zone
  // **Validates: Requirements 1.3, 5.5, 10.4**
  it("emits only upper-case alpha-2 zones, and every event zone has a Population", () => {
    fc.assert(
      fc.property(messyArchiveArb, connectionLogArb, (archive, log) => {
        const probes = parseProbeArchive(archive);
        expect(probes.ok).toBe(true);
        if (!probes.ok) return;

        const populationZones = new Set(probes.witness.populations.map((p) => p.zone));
        for (const population of probes.witness.populations) {
          expect(population.zone).toMatch(ALPHA2);
          for (const device of population.devices) expect(device.zone).toMatch(ALPHA2);
        }

        const connections = parseConnections(log, probes.witness);
        expect(connections.ok).toBe(true);
        if (!connections.ok) return;
        for (const event of connections.witness.events) {
          expect(event.zone).toMatch(ALPHA2);
          expect(populationZones.has(event.zone)).toBe(true);
        }
      }),
      { numRuns: 200 },
    );
  });
});
