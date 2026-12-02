import { describe, expect, it } from "vitest";
import { discoverEvent, discoverGrid, missingOf } from "./fixture-discovery.ts";
import type { EventRef } from "./fixture-discovery.ts";
import { fakeFs } from "./fake-fs.ts";

const event: EventRef = {
  id: "other",
  assumedOnsetUtc: "2024-01-01T00:00:00Z",
  countries: ["XX", "YY"],
};

describe("grid fixtures are found by name", () => {
  it("finds the Iberian file names under another Event, with no code change", () => {
    const fs = fakeFs([
      "fixtures/energy-charts/other/public_power.es.json",
      "fixtures/energy-charts/other/public_power.pt.json",
      "fixtures/energy-charts/other/frequency.json",
      "fixtures/ree/other/demand.json",
    ]);
    const grid = discoverGrid(fs, "other");
    expect(grid.publicPower.map((p) => p.zone)).toEqual(["ES", "PT"]);
    expect(grid.publicPower.every((p) => p.file.present)).toBe(true);
    expect(grid.frequency?.path).toBe("fixtures/energy-charts/other/frequency.json");
    expect(grid.demand?.path).toBe("fixtures/ree/other/demand.json");
    expect(grid.hasGridWitness).toBe(true);
    expect(grid.errors).toEqual([]);
  });

  it("finds nothing for an Event with no grid folder", () => {
    const grid = discoverGrid(fakeFs(["fixtures/energy-charts/iberia/frequency.json"]), "other");
    expect(grid).toMatchObject({
      publicPower: [],
      frequency: null,
      demand: null,
      hasGridWitness: false,
    });
  });

  it("names a file whose code is not alpha-2 as an error", () => {
    const grid = discoverGrid(
      fakeFs(["fixtures/energy-charts/other/public_power.esp.json"]),
      "other",
    );
    expect(grid.publicPower).toEqual([]);
    expect(grid.errors[0]?.path).toBe("fixtures/energy-charts/other/public_power.esp.json");
  });
});

describe("discoverEvent", () => {
  it("looks for weeks 1 to 3 of RIPE Atlas, IODA and IODA controls", () => {
    const fx = discoverEvent(fakeFs([]), event);
    expect(fx.ripeAtlasEarlier.map((e) => e.week)).toEqual([1, 2, 3]);
    expect(fx.ripeAtlasEarlier[0]?.connections.path).toBe(
      "fixtures/ripe-atlas/other/connections.minus1w.json.gz",
    );
    expect(fx.ripeAtlasEarlier[2]?.probes.path).toBe(
      "fixtures/ripe-atlas/other/probes.minus3w.json.gz",
    );
    expect(fx.ioda.map((i) => i.country)).toEqual(["XX", "YY"]);
    expect(fx.ioda[0]?.earlier.map((e) => e.file.path)).toEqual([
      "fixtures/ioda/other/XX.minus1w.json",
      "fixtures/ioda/other/XX.minus2w.json",
      "fixtures/ioda/other/XX.minus3w.json",
    ]);
    expect(fx.iodaControls.map((c) => c.file.path)).toEqual([
      "fixtures/ioda/other/controls.json",
      "fixtures/ioda/other/controls.minus1w.json",
      "fixtures/ioda/other/controls.minus2w.json",
      "fixtures/ioda/other/controls.minus3w.json",
    ]);
  });

  it("marks files present or absent independently, and names the absent half of a pair", () => {
    const fs = fakeFs([
      "fixtures/ripe-atlas/other/connections.minus2w.json.gz",
      "fixtures/ioda/other/XX.minus1w.json",
    ]);
    const fx = discoverEvent(fs, event);
    const two = fx.ripeAtlasEarlier[1];
    expect(two?.connections.present).toBe(true);
    expect(two?.probes.present).toBe(false);
    expect(missingOf(two!.connections, two!.probes)).toEqual([
      "fixtures/ripe-atlas/other/probes.minus2w.json.gz",
    ]);
    expect(fx.ioda[0]?.earlier.map((e) => e.file.present)).toEqual([true, false, false]);
    expect(fx.ioda[1]?.earlier.map((e) => e.file.present)).toEqual([false, false, false]);
  });
});
