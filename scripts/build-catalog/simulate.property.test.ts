// Property 4: A simulation never claims to be measured. **Validates: Requirements 8.7, 8.8**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { validateReplayBundle } from "@flatline/catalog-types";
import { buildBundle } from "./bundle.ts";
import type { Scenario, ScenarioZone } from "./scenario-types.ts";
import { simulate } from "./simulate.ts";
import { makeInput } from "./testkit.ts";

const zone = (code: string): fc.Arbitrary<ScenarioZone> =>
  fc.record({
    zone: fc.constant(code),
    timeZone: fc.constant("Europe/Paris"),
    lat: fc.double({ min: 36, max: 60, noNaN: true }),
    lon: fc.double({ min: -9, max: 25, noNaN: true }),
    spreadDegrees: fc.double({ min: 0, max: 2, noNaN: true }),
    neighbours: fc.constant([]),
    darkAtMinute: fc.integer({ min: 0, max: 30 }),
    silentShare: fc.double({ min: 0, max: 0.95, noNaN: true }),
    recoveryStartMinute: fc.integer({ min: 30, max: 50 }),
    recoveryMinutes: fc.integer({ min: 1, max: 60 }),
    internetOnly: fc.boolean(),
    demandMW: fc.option(fc.integer({ min: 100, max: 50_000 }), { nil: null }),
    devices: fc.record({
      "ripe-atlas-probes": fc.integer({ min: 0, max: 12 }),
      "citizen-sensors": fc.integer({ min: 0, max: 5 }),
      radio: fc.integer({ min: 0, max: 3 }),
    }),
  });

const base = {
  id: "sim",
  name: "Simulation, test",
  start: 1_773_122_400,
  hoursBefore: 1,
  hoursAfter: 1,
  timeZone: "Europe/Paris",
  probeCountsFrom: "none",
  families: {
    "ripe-atlas-probes": { downPerBin: 0.001, upPerBin: 0.25 },
    "citizen-sensors": { intervalSeconds: 145, missShare: 0.02 },
    radio: { intervalSeconds: 120, missShare: 0.03 },
    grid: { signal: "Load", noiseShare: 0.004, dropPerSilentShare: 0.9 },
  },
};

const facts = (v: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] => {
  if (Array.isArray(v)) v.forEach((x) => facts(x, out));
  else if (typeof v === "object" && v !== null) {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o["sourceId"]) && typeof o["certainty"] === "string") out.push(o);
    Object.values(o).forEach((x) => facts(x, out));
  }
  return out;
};

describe("simulation provenance (Property 4)", () => {
  it("never has a Fact that claims to be measured, and the kind is simulation", () => {
    const scenario = fc.record({
      seed: fc.integer({ min: 0, max: 2 ** 31 }),
      zones: fc.tuple(zone("ES"), zone("FR")).map(([a, b]) => [a, b]),
    });
    fc.assert(
      fc.property(scenario, ({ seed, zones }) => {
        const s: Scenario = { ...base, seed, zones };
        const sim = simulate(s, {});
        if (!sim.ok) throw new Error(sim.error);
        const r = buildBundle({
          ...makeInput({ bins: 1, probes: 0, darkFrom: 0, dark: 0, sensors: 0 }),
          kind: "simulation",
          name: s.name,
          zoneTimeZones: { ES: "Europe/Madrid", FR: "Europe/Paris" },
          ...sim.value,
          binStride: 1,
        });
        if (!r.ok) throw new Error(r.error);
        expect(r.value.kind).toBe("simulation");
        const all = facts(r.value);
        expect(all.length).toBeGreaterThan(0);
        for (const f of all) {
          expect(f["certainty"]).toBe("inferred");
          for (const id of f["sourceId"] as string[])
            expect(id.startsWith("simulation:")).toBe(true);
        }
        expect(validateReplayBundle(r.value).ok).toBe(true);
      }),
      { numRuns: 12 },
    );
  });
});
