import { describe, expect, it } from "vitest";
import { validateReplayBundle } from "@flatline/catalog-types";
import { attributionCounts, committedSettings } from "../validate/detector-inputs.ts";
import { FORBIDDEN_WORDS } from "./names.ts";
import { nodeFs } from "./node-fs.ts";
import type { Scenario } from "./scenario-types.ts";
import { SCENARIO_PATH, buildSimulation, expectationLines } from "./simulation.ts";

const fs = nodeFs();
const settings = committedSettings();
const built = buildSimulation(fs, settings, attributionCounts(fs, settings.routesIntactThreshold));
const b = built.fitted.bundle;

describe("the simulation bundle", () => {
  it("is a valid simulation with a neutral name that starts with Simulation", () => {
    expect(b.kind).toBe("simulation");
    expect(b.name.startsWith("Simulation")).toBe(true);
    expect(b.name).not.toMatch(FORBIDDEN_WORDS);
    expect(validateReplayBundle(JSON.parse(built.fitted.text)).ok).toBe(true);
    expect(built.entry.hoursAfterOnset).toBe(13);
    expect(built.entry.kind).toBe("simulation");
  });

  it("marks every Fact as simulated and inferred, and names no real source", () => {
    const text = built.fitted.text;
    expect(text).not.toMatch(/"certainty":"(measured|official|reference)"/);
    expect(text).not.toMatch(/"sourceId":\[("[^s][^"]*"|"s[^i][^"]*")/);
    expect(text).not.toContain("Data: RIPE Atlas");
  });

  it("keeps the engine result when it differs from what a reader expects, and only reports it", () => {
    const s = fs.readJson(SCENARIO_PATH) as Scenario;
    const before = JSON.stringify(b);
    const flipped: Scenario = {
      ...s,
      zones: s.zones.map((z) => ({ ...z, internetOnly: !z.internetOnly })),
    };
    const lines = expectationLines(flipped, b);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines[0]).toMatch(
      /^simulation [A-Z]{2}: a reader expects confirmed \S+; the engine reached \S+, kind \S+$/,
    );
    expect(JSON.stringify(b)).toBe(before);
  });
});
