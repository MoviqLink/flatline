import { describe, expect, it } from "vitest";
import { buildBundle } from "./bundle.ts";
import { makeInput } from "./testkit.ts";

describe("familyCounts and series", () => {
  it("is null, never zero, where the engine has no count", () => {
    const input = makeInput({ bins: 6, probes: 5, darkFrom: 9, dark: 0, sensors: 0 });
    const zones = input.zones.map((z) => ({ ...z, observations: z.observations.map(() => []) }));
    const r = buildBundle({ ...input, zones });
    if (!r.ok) throw new Error(r.error);
    const first = r.value.familyCounts[String(r.value.bins[0])];
    expect(first?.["ripe-atlas-probes"]).toEqual({ expected: null, silent: null });
  });

  it("has no cell for a Family without positions", () => {
    const r = buildBundle({
      ...makeInput({ bins: 4, probes: 5, darkFrom: 9, dark: 0, sensors: 3 }),
      devices: [],
    });
    if (!r.ok) throw new Error(r.error);
    expect(Object.values(r.value.beaconCells).flat()).toEqual([]);
  });

  it("carries no raw series and links each series to its owner", () => {
    const r = buildBundle(makeInput({ bins: 8, probes: 6, darkFrom: 4, dark: 4, sensors: 2 }));
    if (!r.ok) throw new Error(r.error);
    const all = Object.values(r.value.series).flat();
    expect(all.length).toBeGreaterThan(0);
    for (const s of all) {
      expect(s.rawPoints).toBeNull();
      expect(s.ownerUrl).toMatch(/^https:/);
      expect(s.certainty).toBe("inferred");
    }
  });
});
