import { describe, expect, it } from "vitest";
import { validateReplayBundle } from "@flatline/catalog-types";
import type { ReplayBundle } from "@flatline/catalog-types";
import { ran } from "./run-testkit.ts";
import { NOW } from "./testkit.ts";

const ZONES = ["DE", "ES", "PT"];

describe("the live bundle", () => {
  it("is of kind live, with its marks, and passes the validator", async () => {
    const r = await ran({ zones: ZONES });
    const b = JSON.parse(r.files.get("live/state.json") as string) as ReplayBundle;
    expect(validateReplayBundle(b).ok).toBe(true);
    expect(b.kind).toBe("live");
    expect(b.name).toMatch(/^Live reading, \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC$/);
    expect(b.generatedAt).toBe(new Date(NOW * 1000).toISOString().replace(".000Z", "Z"));
    expect(b.verifiedAccount).toMatchObject({
      verdict: "no-precise-source",
      quote: null,
      verifiedOnsetUtc: null,
    });
    expect(b.bins).toHaveLength(96);
    expect(b.missingWitnesses).toEqual([
      "energy-charts",
      "ioda",
      "ree",
      "ripestat",
      "sensor-community",
      "wspr",
    ]);
  });

  it("never calls a zone confirmed from one block alone", async () => {
    const r = await ran({
      zones: ZONES,
      dark: { ES: { share: 1, fromBin: 60 }, PT: { share: 1, fromBin: 60 } },
    });
    for (const z of Object.values(r.state.zones)) expect(z.level).not.toBe("confirmed");
    expect(r.state.zones["ES"]?.level).toBe("watch");
    expect(r.state.zones["ES"]?.supportingBlocks).toEqual(["atlas"]);
    expect(r.state.reading.zonesByLevel).toEqual({ none: 1, watch: 2, confirmed: 0 });
  });

  it("states no time for the return of power", async () => {
    const r = await ran({ zones: ZONES, dark: { ES: { share: 1, fromBin: 60 } } });
    const all = [...r.files.values()].join("\n").toLowerCase();
    expect(all).not.toMatch(/restor|will return|expected back|back at/);
  });
});
