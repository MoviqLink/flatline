import { describe, expect, it } from "vitest";
import type { ZoneResult, ZoneWitness } from "@flatline/engine";
import { ran } from "./run-testkit.ts";

const ZONES = ["DE", "ES", "PT"];

describe("a zone with witnesses and no dark-share family", () => {
  it("is written with a source on its probability and no dark share", async () => {
    const r = await ran({ zones: ZONES, down: ["atlas.ripe.net"], grid: ["DE"] });
    expect(r.state.reading.zonesByLevel).toEqual({ none: 1, watch: 0, confirmed: 0 });
    expect(r.state.reading.zonesNoReading).toBe(2);
    const de = r.state.zones["DE"];
    expect(de?.level).toBe("none");
    expect(de?.probability?.sourceId).toEqual(["energy-charts"]);
    expect(de?.darkShare).toBeNull();
    expect(de?.darkShareInterval).toBeNull();
    expect(de?.kind).toBeNull();
    expect(de?.line).toBe("FL1.PRV DE 20261203T1205Z NONE P0.00 D0.00 I0.00-1.00 B0");
    expect(de?.missingWitnesses).toContain("ripe-atlas");
    expect(r.state.sources["ripe-atlas"]?.answered).toBe(false);
    for (const z of ["ES", "PT"]) {
      expect(r.state.zones[z]?.level).toBe("no_reading");
      expect(r.state.zones[z]?.probability).toBeNull();
    }
    expect(r.files.get("lite/DE.html")).toContain("Dark share: none.");
  });

  it("keeps the dark share and its sources when RIPE Atlas answers", async () => {
    const r = await ran({ zones: ZONES, grid: ["DE"] });
    expect(r.state.reading.zonesByLevel).toEqual({ none: 3, watch: 0, confirmed: 0 });
    const de = r.state.zones["DE"];
    expect(de?.probability?.sourceId).toEqual(["ripe-atlas"]);
    expect(de?.darkShare?.sourceId).toEqual(["ripe-atlas"]);
    expect(de?.darkShareInterval?.upper.sourceId).toEqual(["ripe-atlas"]);
  });

  it("gives a null probability when the used families name no source", async () => {
    const { figuresOf } = await import("./to-state-figures.ts");
    const fact = { value: 0, unit: "probability", sourceId: [], observedAt: 1, retrievedAt: 1 };
    const r = {
      pOutage: { ...fact, certainty: "inferred" },
      fusedDarkShare: { ...fact, certainty: "inferred" },
      witnesses: { used: ["grid"] },
    } as unknown as ZoneResult;
    const d = [{ family: "grid", sourceIds: [] }] as unknown as ZoneWitness[];
    expect(figuresOf(r, d)).toEqual({
      probability: null,
      darkShare: null,
      darkShareInterval: null,
    });
  });
});
