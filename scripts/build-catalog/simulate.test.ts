import { describe, expect, it } from "vitest";
import { nodeFs } from "./node-fs.ts";
import { readZoneTimeZones } from "./reference.ts";
import type { Scenario } from "./scenario-types.ts";
import { scenarioProblem } from "./scenario-types.ts";
import { simulate } from "./simulate.ts";
import { SCENARIO_PATH, fixtureProbeCounts } from "./simulation.ts";

const fs = nodeFs();
const scenario = fs.readJson(SCENARIO_PATH) as Scenario;
const small: Scenario = {
  ...scenario,
  hoursBefore: 1,
  hoursAfter: 1,
  zones: scenario.zones.slice(0, 2),
};

describe("the scenario", () => {
  it("has a dozen or more European zones, a cascade, one internet-only zone, never all silent", () => {
    expect(scenarioProblem(scenario)).toBeNull();
    expect(scenario.zones.length).toBeGreaterThanOrEqual(12);
    expect(scenario.zones.filter((z) => z.internetOnly)).toHaveLength(1);
    const internet = scenario.zones.find((z) => z.internetOnly);
    expect(internet?.demandMW).not.toBeNull();
    for (const z of scenario.zones) {
      expect(z.silentShare).toBeLessThan(1);
      expect(z.timeZone.startsWith("Europe/")).toBe(true);
    }
    const first = scenario.zones.find((z) => z.darkAtMinute === 0);
    const later = scenario.zones.filter((z) => z.darkAtMinute > 0 && !z.internetOnly);
    expect(later.every((z) => z.neighbours.length > 0)).toBe(true);
    expect(first?.neighbours.length).toBeGreaterThan(0);
    const starts = scenario.zones.map((z) => z.recoveryStartMinute);
    expect(Math.max(...starts) - Math.min(...starts)).toBeGreaterThanOrEqual(120);
    expect(scenario.name.startsWith("Simulation")).toBe(true);
  });

  it("agrees with reference/zone-time-zones.json wherever both have the zone", () => {
    const ref = readZoneTimeZones(fs);
    for (const z of scenario.zones)
      if (ref[z.zone] !== undefined) expect(z.timeZone).toBe(ref[z.zone]);
  });

  it("uses the real probe count where the fixture has the zone", () => {
    const counts = fixtureProbeCounts(fs, scenario);
    const r = simulate(small, counts);
    if (!r.ok) throw new Error(r.error);
    const es = r.value.zones.find((z) => z.zone === "ES");
    const obs = es?.observations[0]?.find((o) => o.kind === "device");
    expect(obs?.kind === "device" && obs.n).toBe(
      counts["ES"] ?? small.zones[0]?.devices["ripe-atlas-probes"],
    );
  });

  it("gives the same output for the same seed and another for another seed", () => {
    const a = JSON.stringify(simulate(small, {}));
    expect(JSON.stringify(simulate(small, {}))).toBe(a);
    expect(JSON.stringify(simulate({ ...small, seed: small.seed + 1 }, {}))).not.toBe(a);
  });

  it("refuses a scenario where every device falls silent", () => {
    const z = { ...(small.zones[0] as Scenario["zones"][number]), silentShare: 1 };
    expect(simulate({ ...small, zones: [z] }, {}).ok).toBe(false);
  });
});
