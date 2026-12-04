import { describe, expect, it } from "vitest";
import { stateFile } from "./state-testkit.js";
import type { Loose } from "./state-testkit.js";
import { validateStateFile } from "./validate-state.js";

const fact = (value: number, unit: string): Loose => ({
  value,
  unit,
  sourceId: ["ree"],
  observedAt: 1200,
  retrievedAt: 1500,
  certainty: "inferred",
});

const withGrid = (patch: Loose): Loose => {
  const s = stateFile();
  s["grid"] = {
    ES: {
      operatorFeed: true,
      family: "grid",
      demand: fact(25000, "megawatts"),
      reference: fact(26000, "megawatts"),
      baseline: null,
      ratio: fact(0.96, "ratio"),
      series: [],
      ...patch,
    },
  };
  return s;
};

describe("a grid zone with no engine baseline", () => {
  it("accepts null for the reference and the ratio, and for those two only", () => {
    expect(validateStateFile(withGrid({})).ok).toBe(true);
    expect(validateStateFile(withGrid({ reference: null, ratio: null })).ok).toBe(true);
    const bad = validateStateFile(withGrid({ demand: null }));
    expect(bad).toEqual({ ok: false, path: "grid.ES.demand" });
    expect(validateStateFile(withGrid({ reference: undefined })).ok).toBe(false);
  });

  it("accepts a reading without generation, with none, and with one whose figures are all facts", () => {
    const power = fact(7000, "megawatts");
    const mix = { sources: [{ name: "Nuclear", power }], total: power };
    const path = (generation: Loose): unknown => validateStateFile(withGrid({ generation }));
    expect(validateStateFile(withGrid({ generation: null })).ok).toBe(true);
    expect(validateStateFile(withGrid({ generation: mix })).ok).toBe(true);
    expect(path({ ...mix, total: null })).toEqual({ ok: false, path: "grid.ES.generation.total" });
    expect(path({ ...mix, sources: [{ name: "", power }] })).toEqual({
      ok: false,
      path: "grid.ES.generation.sources.0.name",
    });
    expect(path({ ...mix, sources: [{ name: "Solar" }] })).toEqual({
      ok: false,
      path: "grid.ES.generation.sources.0.power",
    });
    expect(path({ total: power })).toEqual({ ok: false, path: "grid.ES.generation.sources" });
  });
});
