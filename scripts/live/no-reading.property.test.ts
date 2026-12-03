import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { StateFile } from "@flatline/catalog-types";
import { ran } from "./run-testkit.ts";

const ZONES = ["DE", "ES", "PT"];

// Feature: live-reading, Property 4: missing witnesses never produce a normal reading
// **Validates: Requirements 3.2, 3.4, 3.5**
describe("a source that fails", () => {
  it("leaves the zones that depended only on it with no reading, never normal", async () => {
    await fc.assert(
      fc.asyncProperty(fc.subarray(ZONES), async (blind) => {
        const r = await ran({
          zones: ZONES,
          noProbes: blind,
          dark: { ES: { share: 0.8, fromBin: 80 } },
        });
        for (const z of ZONES) {
          const level = r.state.zones[z]?.level;
          if (blind.includes(z)) expect(level).toBe("no_reading");
          else expect(level).not.toBe("no_reading");
        }
        expect(r.state.reading.zonesNoReading).toBe(blind.length);
        // The files are still all written.
        expect(r.files.has("lite/index.html")).toBe(true);
        for (const z of blind) expect(r.files.get(`api/v1/line/${z}.txt`)).toContain("NOWIT");
      }),
      { numRuns: 12 },
    );
  });

  it("names the missing witness and keeps only the time it was last seen", async () => {
    const previous = (await ran({ zones: ZONES })).state;
    const seen = previous.sources["ripe-atlas"]?.lastObservationAt;
    expect(seen).toBeTypeOf("number");
    const r = await ran(
      { zones: ZONES, down: ["atlas.ripe.net"] },
      { previous: previous as StateFile },
    );
    expect(r.state.reading.zonesNoReading).toBe(ZONES.length);
    expect(r.state.sources["ripe-atlas"]).toMatchObject({
      answered: false,
      lastObservationAt: seen,
    });
    expect(r.state.sources["ripe-atlas"]?.note).toContain("Last seen");
    for (const z of ZONES) {
      expect(r.state.zones[z]?.missingWitnesses).toContain("ripe-atlas");
      expect(r.state.zones[z]?.level).toBe("no_reading");
      expect(r.state.zones[z]?.probability).toBeNull();
    }
    expect(r.state.devices["ripe-atlas-probes"]).toBeUndefined();
  });
});
