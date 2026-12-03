import { describe, expect, it } from "vitest";
import { validateReplayBundle } from "@flatline/catalog-types";
import { buildBundle } from "./bundle.ts";
import { makeInput } from "./testkit.ts";

const shape = { bins: 24, probes: 12, darkFrom: 12, dark: 9, sensors: 4 };

function built(extra = {}) {
  const r = buildBundle(makeInput(shape, extra));
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

describe("buildBundle", () => {
  it("flags real-time results false and hindsight results true", () => {
    const b = built();
    const es = Object.values(b.results["ES"] ?? {});
    expect(es).toHaveLength(24);
    expect(es.every((r) => !r.hindsight)).toBe(true);
    expect(Object.values(b.hindsight["ES"] ?? {}).every((r) => r.hindsight)).toBe(true);
  });

  it("keeps a zone with no witness, with the engine note", () => {
    const b = built();
    expect(b.zones).toContain("AD");
    expect(Object.values(b.results["AD"] ?? {})[0]?.note).toBe("No witnesses here");
    expect(b.series["AD"]).toEqual([]);
  });

  it("keeps every k-th Engine_Bin with the stride", () => {
    const b = built({ binStride: 4 });
    expect(b.bins).toHaveLength(6);
    expect((b.bins[1] as number) - (b.bins[0] as number)).toBe(1200);
    expect(Object.keys(b.familyCounts)).toHaveLength(6);
  });

  it("gives equal bundles for equal inputs", () => {
    expect(JSON.stringify(built())).toBe(JSON.stringify(built()));
  });

  it("counts probes from the engine input and leaves no device id in the file", () => {
    const b = built();
    const last = String(b.bins[b.bins.length - 1]);
    expect(b.familyCounts[last]?.["ripe-atlas-probes"]?.expected?.value).toBe(24);
    expect(b.familyCounts[last]?.["ripe-atlas-probes"]?.silent?.value).toBe(18);
    expect(JSON.stringify(b)).not.toMatch(/ES-p|PT-s/);
    const hb = b.familyCounts[last]?.["citizen-sensors"];
    expect(hb?.expected?.value).toBe(8);
    expect(hb?.silent?.value).toBe(4);
    const lit = (b.beaconCells[last] ?? []).filter((c) => c.family === "citizen-sensors");
    expect(lit.reduce((s, c) => s + c.count, 0)).toBe(4);
  });

  it("marks every Fact of a simulation and rejects a mismatch through the validator", () => {
    const sim = built({ kind: "simulation", name: "Simulation, test" });
    expect(JSON.stringify(sim)).not.toContain('"measured"');
    expect(validateReplayBundle(sim).ok).toBe(true);
    const recordedWithSim = { ...sim, kind: "recorded" };
    expect(validateReplayBundle(recordedWithSim).ok).toBe(false);
    const simWithMeasured = { ...built(), kind: "simulation" };
    expect(validateReplayBundle(simWithMeasured).ok).toBe(false);
  });
});
