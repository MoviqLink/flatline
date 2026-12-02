import { validateReplayBundle, type BeaconCell, type ReplayBundle } from "@flatline/catalog-types";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { beaconFamilies, drawnCollection } from "./BeaconLayer.js";

const BINS = iberiaTestBundle.bins;

const size = fc.oneof(
  fc.double({ min: 0, max: 99.99, noNaN: true }),
  fc.double({ min: 100, max: 2000, noNaN: true }),
  fc.constantFrom(100, Number.NaN, Number.POSITIVE_INFINITY, -5),
);

const cell: fc.Arbitrary<BeaconCell> = fc.record({
  cellId: fc.stringMatching(/^[0-9]{1,3}\/[0-9]{1,3}$/),
  zone: fc.constantFrom("ES", "PT"),
  family: fc.constantFrom("citizen-sensors", "radio", "grid-probe"),
  lat: fc.double({ min: -90, max: 90, noNaN: true }),
  lon: fc.double({ min: -180, max: 180, noNaN: true }),
  cellSizeKm: size,
  count: fc.integer({ min: 0, max: 500 }),
});

const withCells = (byBin: Record<string, BeaconCell[]>): ReplayBundle => ({
  ...iberiaTestBundle,
  beaconCells: Object.fromEntries(BINS.map((b) => [String(b), byBin[String(b)] ?? []])),
});

/** A cell passes when the validator accepts a bundle that holds only that cell. */
const passes = (c: BeaconCell): boolean =>
  validateReplayBundle(withCells({ [String(BINS[0])]: [c] })).ok;

/**
 * Feature: observatory-map, Property: beacon fidelity.
 * **Validates: Requirements 1.2**
 */
describe("beacon fidelity", () => {
  it("the base bundle without cells is valid", () => {
    expect(validateReplayBundle(withCells({})).ok).toBe(true);
  });

  it("draws exactly the cells that pass the validator, at their centre, with no id", () => {
    fc.assert(
      fc.property(
        fc.dictionary(fc.constantFrom(...BINS.map(String)), fc.array(cell, { maxLength: 8 })),
        fc.constantFrom(...BINS),
        (byBin, bin) => {
          const bundle = withCells(byBin);
          const expected = (bundle.beaconCells[String(bin)] ?? []).filter(passes);
          const drawn = drawnCollection(bundle, bin).features;
          expect(
            drawn.map((f) => [f.geometry.coordinates, f.properties.family, f.properties.count]),
          ).toEqual(expected.map((c) => [[c.lon, c.lat], c.family, c.count]));
          expect(drawn.every((f) => f.properties.cellSizeKm >= 100)).toBe(true);
          expect(JSON.stringify(drawn)).not.toMatch(/cellId|callsign|deviceId/i);
          for (const f of drawn) expect(beaconFamilies(bundle)).toContain(f.properties.family);
        },
      ),
    );
  });
});
