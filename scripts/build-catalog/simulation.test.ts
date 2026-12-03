import { describe, expect, it } from "vitest";
import { validateReplayBundle } from "@flatline/catalog-types";
import { attributionCounts, committedSettings } from "../validate/detector-inputs.ts";
import { FORBIDDEN_WORDS } from "./names.ts";
import { nodeFs } from "./node-fs.ts";
import type { Scenario } from "./scenario-types.ts";
import {
  SCENARIO_PATH,
  buildSimulation,
  expectationLines,
  fixtureProbeCounts,
} from "./simulation.ts";
import { runZone } from "./steps.ts";
import { simulate } from "./simulate.ts";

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

describe("the engine state of the simulation after a recovery", () => {
  const scenario = fs.readJson(SCENARIO_PATH) as Scenario;
  const sim = simulate(scenario, fixtureProbeCounts(fs, scenario));
  if (!sim.ok) throw new Error(sim.error);
  const counts = attributionCounts(fs, settings.routesIntactThreshold);
  const runs = sim.value.zones.map((z) => {
    const r = runZone(z, {
      start: sim.value.start,
      binCount: sim.value.binCount,
      settings,
      counts,
    } as Parameters<typeof runZone>[1]);
    if (!r.ok) throw new Error(r.error);
    return { z, run: r.value };
  });

  it("opens no episode in a bin where no detecting family CUSUM rose", () => {
    for (const { z, run } of runs) {
      const detecting = z.descriptors.filter((d) => d.detects).map((d) => d.family);
      const cusum = (i: number, f: string): number =>
        i < 0 ? 0 : (run.states[i]?.core.families[f]?.cusum ?? 0);
      run.results.forEach((r, i) => {
        const opened = r.episode.open && !(run.results[i - 1]?.episode.open ?? false);
        if (!opened) return;
        expect(
          detecting.some((f) => cusum(i, f) > cusum(i - 1, f)),
          `${z.zone} bin ${i}`,
        ).toBe(true);
      });
    }
  });

  it("has level none in every bin after the first episode closes", () => {
    for (const { z, run } of runs) {
      const opened = run.results.findIndex((r) => r.episode.open);
      const close = run.results.findIndex((r, i) => i > opened && opened >= 0 && !r.episode.open);
      if (close < 0) continue;
      for (const r of run.results.slice(close)) expect(r.level, z.zone).toBe("none");
    }
  });

  it("gives no level without an open episode", () => {
    for (const { run } of runs) {
      for (const r of run.results) if (r.level !== "none") expect(r.episode.open).toBe(true);
    }
  });
});
