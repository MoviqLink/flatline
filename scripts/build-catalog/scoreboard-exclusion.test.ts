// The simulation never enters the scoreboard or any validation figure (Requirement 8.10).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readEvents } from "../validate/detector-inputs.ts";
import { discoverFixtures } from "../validate/fixture-discovery.ts";
import { ROOT, nodeFs } from "./node-fs.ts";
import type { Scenario } from "./scenario-types.ts";
import { SCENARIO_PATH } from "./simulation.ts";

const fs = nodeFs();
const id = (fs.readJson(SCENARIO_PATH) as Scenario).id;
const here = join(ROOT, "scripts/build-catalog");
const ALLOWED = new Set([
  "detector-run.ts",
  "detector-descriptors.ts",
  "detector-inputs.ts",
  "detector-bins.ts",
  "detector-sources.ts",
  "detector-window.ts",
  "fixture-discovery.ts",
]);

describe("the simulation and the scoreboard", () => {
  it("is in no event list the validation reads", () => {
    const events = readEvents(fs);
    expect(events.map((e) => e.id)).not.toContain(id);
    expect(discoverFixtures(fs, events).map((e) => e.event)).not.toContain(id);
    const board = readFileSync(join(ROOT, "validation/scoreboard.json"), "utf8");
    expect(board).not.toContain(id);
    expect(board).not.toContain("simulation:");
  });

  it("is built by code that imports nothing of the scoreboard builder", () => {
    for (const f of readdirSync(here).filter((n) => n.endsWith(".ts"))) {
      const text = readFileSync(join(here, f), "utf8");
      for (const m of text.matchAll(/from "\.\.\/validate\/([^"]+)"/g)) {
        expect(ALLOWED.has(m[1] as string), `${f} imports ${m[1] as string}`).toBe(true);
      }
    }
  });

  it("is not read by any file of scripts/validate", () => {
    const dir = join(ROOT, "scripts/validate");
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".ts"))) {
      const text = readFileSync(join(dir, f), "utf8");
      expect(text).not.toContain("build-catalog");
      expect(text).not.toContain(id);
    }
  });
});
