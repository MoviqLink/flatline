import { describe, expect, it } from "vitest";
import { validateCatalogIndex, validateReplayBundle } from "@flatline/catalog-types";
import type { ReplayBundle } from "@flatline/catalog-types";
import {
  ACCOUNT_DIFFERS,
  iberiaTestBundle as b,
  iberiaTestBundleDiffers,
} from "./iberia-test-bundle.js";
import { asSimulation } from "./as-simulation.js";
import { iberiaTestBundleSimulation as sim } from "./iberia-test-bundle.simulation.js";
import { testCatalog } from "./test-catalog.js";
import { testScoreboard } from "./test-scoreboard.js";
import { readScoreboardFile } from "@flatline/catalog-types";

const FORBIDDEN = /blackout|power outage/i;
const all = (zone: string) => Object.values(b.results[zone] ?? {});

describe("Test_Bundle", () => {
  it("passes the validator, in every variant", () => {
    for (const v of [b, sim, iberiaTestBundleDiffers]) {
      expect(validateReplayBundle(JSON.parse(JSON.stringify(v)))).toMatchObject({ ok: true });
    }
    expect(validateCatalogIndex(testCatalog)).toMatchObject({ ok: true });
    expect(readScoreboardFile(testScoreboard)).toMatchObject({ ok: true });
  });

  it("is marked as test data, with at most 12 bins of 5 minutes", () => {
    expect(b.name).toContain("test data");
    expect(b.bins.length).toBeLessThanOrEqual(12);
    expect(b.bins.every((t, i) => i === 0 || t - (b.bins[i - 1] as number) === 300)).toBe(true);
    expect(b.zoneTimeZones["ES"]).toBe("Europe/Madrid");
    expect(b.zoneTimeZones["PT"]).toBe("Europe/Lisbon");
    for (const z of b.zones) expect(b.zoneTimeZones[z]).toBeTruthy();
  });

  it("covers the items of Requirement 23.3", () => {
    const levels = new Set(
      Object.values(b.results).flatMap((m) => Object.values(m).map((r) => r.level)),
    );
    expect([...levels].sort()).toEqual(["confirmed", "none", "watch"]);
    expect(
      all("ES-CN").every((r) => r.note === "No witnesses here" && r.witnesses.used.length === 0),
    ).toBe(true);
    expect(all("ES-IB").every((r) => r.note === null && r.witnesses.used.length === 0)).toBe(true);
    expect(all("PT").some((r) => r.disagreements.length > 0)).toBe(true);
    expect(all("FR").some((r) => r.provisional)).toBe(true);
    expect(b.zones).toContain("XZ"); // not in countries.geo.json
    const series = Object.values(b.series).flat();
    expect(series.some((s) => s.rawPoints === null)).toBe(true);
    const cells = Object.values(b.beaconCells).flat();
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.every((c) => c.cellSizeKm >= 100 && c.family)).toBe(true);
    const counts = Object.values(b.familyCounts).flatMap((m) => Object.values(m));
    expect(counts.some((c) => c.silent === null)).toBe(true);
    expect(b.verifiedAccount.verdict).toBe("match");
    expect(ACCOUNT_DIFFERS.verdict).toBe("differs");
    expect(iberiaTestBundleDiffers.verifiedAccount.verdict).toBe("differs");
  });

  it("uses reference counts for the Iberian zones", () => {
    const last = b.bins[b.bins.length - 1] as number;
    expect(b.familyCounts[String(last)]?.["citizen-sensors"]?.expected?.value).toBe(26);
    expect(b.familyCounts[String(last)]?.["citizen-sensors"]?.silent?.value).toBe(23);
    expect(b.results["ES"]?.[String(last)]?.fusedDarkShare.value).toBeCloseTo(0.86, 2);
  });

  it("differs in the simulation variant by kind, name and Fact provenance only", () => {
    const strip = (x: ReplayBundle) => ({ ...x, kind: "", name: "" });
    expect(sim.kind).toBe("simulation");
    expect(sim.name).toContain("test data");
    expect(strip(sim)).toEqual(strip(asSimulation(b)));
    expect(JSON.stringify(b)).not.toContain("simulation:");
    expect(JSON.stringify(sim)).not.toContain('"measured"');
    expect(validateReplayBundle(sim).ok).toBe(true);
  });

  it("keeps the word rule outside the Kind_Label and the quote", () => {
    const clean = JSON.parse(
      JSON.stringify(b, (k, v: unknown) =>
        k === "kindLabel" || k === "quote" || k === "sourceUrl" ? null : v,
      ),
    );
    expect(JSON.stringify(clean)).not.toMatch(FORBIDDEN);
    expect(JSON.stringify(sim.name)).not.toMatch(FORBIDDEN);
    expect(JSON.stringify(testCatalog)).not.toMatch(FORBIDDEN);
  });
});
