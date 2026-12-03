// Property 8: A missing witness is named, never invented. **Validates: Requirements 6.1, 6.2, 10.1**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { discoverEvent } from "../validate/fixture-discovery.ts";
import { loadRecorded } from "./fixtures.ts";
import { hiding, nodeFs } from "./node-fs.ts";

const real = nodeFs();
const EVENT = { id: "chequia", assumedOnsetUtc: "2025-07-04T09:51:00Z", countries: ["CZ"] };
const onset = Date.parse(EVENT.assumedOnsetUtc) / 1000;
const DIRS: Record<string, string> = {
  "ripe-atlas": "fixtures/ripe-atlas",
  ioda: "fixtures/ioda",
  ripestat: "fixtures/ripestat",
  "energy-charts": "fixtures/energy-charts",
};

function load(hidden: readonly string[]) {
  const fs = hiding(
    real,
    hidden.map((h) => DIRS[h] as string),
  );
  return loadRecorded(fs, discoverEvent(fs, EVENT), onset);
}

const sourcesOf = (w: ReturnType<typeof load>) =>
  new Set(w.zones.flatMap((z) => z.descriptors.flatMap((d) => d.sourceIds)));

describe("loadRecorded", () => {
  it("names a hidden witness and gives it no descriptor and no observation", () => {
    const w = load(["ioda"]);
    expect(w.missingWitnesses).toContain("ioda");
    expect(sourcesOf(w).has("ioda")).toBe(false);
    const fams = w.zones.flatMap((z) => z.observations.flat().map((o) => o.family));
    expect(fams.some((f) => f.startsWith("ioda-"))).toBe(false);
  });

  it("keeps every zone, with no witness, when no fixture exists at all", () => {
    const w = load(Object.keys(DIRS));
    expect(w.zones.map((z) => z.zone)).toEqual(["CZ"]);
    expect(w.zones[0]?.descriptors).toEqual([]);
    expect(w.devices).toEqual([]);
    expect(w.missingWitnesses).toEqual(expect.arrayContaining(Object.keys(DIRS)));
  });

  it("P8: for any hidden set, each hidden witness is named and absent", () => {
    fc.assert(
      fc.property(fc.subarray(Object.keys(DIRS)), (hidden) => {
        const w = load(hidden);
        const used = sourcesOf(w);
        for (const h of hidden) {
          expect(w.missingWitnesses).toContain(h);
          expect(used.has(h)).toBe(false);
        }
        for (const id of w.missingWitnesses) expect(used.has(id)).toBe(false);
        expect([...w.missingWitnesses].sort()).toEqual(w.missingWitnesses);
      }),
      { numRuns: 6 },
    );
  });
});
