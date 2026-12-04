import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { iberiaTestBundle } from "../src/test-support/iberia-test-bundle.ts";
import { consoleData, scriptJson } from "./replay-console-data.ts";
import { consoleMap } from "./replay-console-map.ts";
import { writeReplayConsoles } from "./replay-console.ts";

const identity = ([lon, lat]: readonly [number, number]) => [lon, lat] as const;

describe("offline replay control panels", () => {
  it("uses only the archive's explicit counts and cell observations", () => {
    const [first, second] = iberiaTestBundle.bins;
    const point = {
      cellId: "test",
      family: "ripe-atlas-probes",
      zone: "ES",
      lat: 40,
      lon: -4,
      cellSizeKm: 100,
      count: 0,
    };
    const count = {
      value: 10,
      unit: "count" as const,
      sourceId: ["ripe-atlas"],
      observedAt: first!,
      retrievedAt: first!,
      certainty: "measured" as const,
    };
    const tally = { expected: count, silent: { ...count, value: 2 } };
    const archived = {
      ...iberiaTestBundle,
      beaconCells: { [String(first)]: [point] },
      familyCounts: { [String(first)]: { "ripe-atlas-probes": tally } },
      bins: [first!, second!],
    };
    const output = consoleData(archived, {}, identity);
    expect(output.families[0]?.cells[0]?.readings).toEqual([0, null]);
    expect(output.families[0]?.totals[0]).toEqual([10, 2]);
    expect(output.families[0]?.totals[1]).toBeNull();
    expect(output.power.ES).toEqual([]);
  });

  it("projects the active shape without any online source", () => {
    const shape = {
      properties: { iso2: "ES", name: "Spain" },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-9, 36],
            [3, 36],
            [3, 43],
            [-9, 43],
            [-9, 36],
          ],
        ],
      },
    };
    const map = consoleMap({ type: "FeatureCollection", features: [shape] }, ["ES"], []);
    expect(map.boundaries).toContain('data-zone="ES"');
    expect(map.labels).toContain('data-zone-name="ES"');
    expect(map.land).toBe("");
    expect(map.project([-9, 36])[0]).toBeGreaterThan(0);
    expect(map.project([3, 43])[1]).toBeGreaterThan(0);
  });

  it("labels the fictional scenario and never lets archived text close an inline script", () => {
    const archived = { ...iberiaTestBundle, kind: "simulation" as const, name: "</script>" };
    const output = consoleData(archived, {}, identity, "/catalog/simulation.json");
    expect(output.when).toBe("simulation");
    expect(output.simulated).toBe(true);
    expect(output.attributionPath).toBeNull();
    expect(scriptJson(output)).not.toContain("</script>");
    expect(JSON.parse(scriptJson(output)).title.en).toBe("</script>");
  });

  it("writes an empty manifest when the offline catalog has not been built", () => {
    const site = mkdtempSync(join(tmpdir(), "flatline-replay-console-"));
    writeFileSync(join(site, "fixture.txt"), "offline");
    expect(writeReplayConsoles(site)).toEqual([]);
    expect(JSON.parse(readFileSync(join(site, "repeticiones", "index.json"), "utf8"))).toEqual({
      events: [],
    });
  });
});
