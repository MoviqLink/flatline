import { describe, expect, it } from "vitest";
import { loadSettings } from "@flatline/engine";
import { atlasSilent, levelBins, routesRatios, windowStart } from "./detector-bins.ts";
import type { AtlasEvent } from "./detector-bins.ts";
import { blockMap, descriptorFor, descriptorsFor } from "./detector-descriptors.ts";
import { runZoneWindow } from "./detector-run.ts";
import { zoneWindow } from "./detector-window.ts";
import type { ZoneData } from "./detector-sources.ts";

const S = 1_745_818_380; // an onset of 10:33 minus five hours, not on a bin boundary
const aligned = windowStart(S + 5 * 3600, 0);

describe("window bins", () => {
  it("starts on a multiple of 300 s, at or before onset - 5 h, by less than one bin", () => {
    expect(aligned % 300).toBe(0);
    expect(S - aligned).toBeLessThan(300);
    expect(S - aligned).toBeGreaterThanOrEqual(0);
    expect(windowStart(S + 5 * 3600, 1)).toBe(aligned - 7 * 86_400);
  });

  it("leaves a bin with no published point null, never zero", () => {
    const bins = levelBins(
      [
        { t: aligned + 10, v: 4 },
        { t: aligned + 20, v: 6 },
        { t: aligned + 700, v: null },
      ],
      aligned,
    );
    expect(bins[0]).toBe(5);
    expect(bins[1]).toBeNull();
    expect(bins[2]).toBeNull();
    expect(bins).toHaveLength(96);
  });

  it("counts a probe that disconnects several times once, and a reconnected one no more", () => {
    const events: AtlasEvent[] = [
      { t: aligned + 10, deviceId: "a", kind: "down" },
      { t: aligned + 20, deviceId: "a", kind: "up" },
      { t: aligned + 30, deviceId: "a", kind: "down" },
      { t: aligned + 40, deviceId: "b", kind: "down" },
      { t: aligned + 350, deviceId: "b", kind: "up" },
    ];
    const bins = atlasSilent(events, aligned);
    expect(bins[0]).toStrictEqual(["a", "b"]);
    expect(bins[1]).toStrictEqual(["a", "b"]); // b was still down at the start of bin 1
    expect(bins[2]).toStrictEqual(["a"]);
  });

  it("gives a routing ratio from earlier data only, and null before three earlier points", () => {
    const points = Array.from({ length: 30 }, (_, i) => ({
      t: aligned + i * 600,
      v: i < 20 ? 1000 : 400,
    }));
    const ratios = routesRatios(points, aligned);
    expect(ratios[0]).toBeNull();
    expect(ratios[30]).toBeCloseTo(1, 6);
    expect(ratios[60] ?? 1).toBeLessThan(0.5);
  });
});

describe("descriptors from the registry", () => {
  it("take block, detects and the radio slot from the Family declarations", () => {
    const radio = descriptorFor("radio", ["wspr"]);
    expect(radio).toMatchObject({
      block: "radio",
      detects: true,
      type: "heartbeat",
      baselineSlot: 300,
    });
    expect(descriptorFor("ripe-atlas-probes", ["ripe-atlas"])).toMatchObject({
      block: "atlas",
      feedsAttribution: false,
      type: "device",
    });
  });

  it("give only Load and real the evidence flag in the grid Family", () => {
    const grid = descriptorFor("grid", ["energy-charts", "ree"]);
    const flagged = (grid?.signals ?? []).filter((s) => s.evidence).map((s) => s.signal);
    expect(flagged).toStrictEqual(["Load", "real"]);
    expect((grid?.signals ?? []).find((s) => s.signal === "Solar")?.evidence).toBe(false);
  });

  it("map frequency to a two-sided level signal that serves its zones and detects nothing", () => {
    const f = descriptorFor("grid-frequency", ["energy-charts"]);
    expect(f).toMatchObject({ detects: false, feedsAttribution: true, block: "grid-frequency" });
    expect(f?.signals).toStrictEqual([{ signal: "frequency", evidence: true, twoSided: true }]);
    expect(f?.servedZones).toContain("ES");
  });

  it("declare no Family for a source that is not in the window, and none for IODA when removed", () => {
    expect(descriptorsFor(["ripe-atlas"]).map((d) => d.family)).toStrictEqual([
      "ripe-atlas-probes",
    ]);
    expect(descriptorsFor(["ripe-atlas", "ioda"]).map((d) => d.family)).toContain("ioda-telescope");
  });

  it("write the Block map of the nine Families", () => {
    expect(Object.keys(blockMap())).toHaveLength(9);
    expect(blockMap()["routing"]).toStrictEqual({
      block: "routing",
      detects: false,
      feedsAttribution: true,
    });
  });
});

describe("a zone with one Block cannot be confirmed", () => {
  it("stays at watch at most when only the atlas Block speaks, however many probes go silent", () => {
    const events: AtlasEvent[] = Array.from({ length: 100 }, (_, i) => ({
      t: aligned + 50 * 300 + i,
      deviceId: `p${String(i)}`,
      kind: "down" as const,
    }));
    const data: ZoneData = {
      atlas: { probes: 100, events },
      ioda: null,
      routing: null,
      sensors: null,
      wspr: null,
      demand: null,
      frequency: null,
    };
    const input = zoneWindow("XX", aligned, data, { withoutIodaRipestat: false });
    expect(input).not.toBeNull();
    if (input === null) return;
    const settings = loadSettings();
    if (!settings.ok) throw new Error("settings");
    const run = runZoneWindow(input, {
      settings: settings.value,
      counts: {
        routesIntactGivenPower: 14,
        routesNotIntactGivenPower: 1,
        routesIntactGivenInternet: null,
        routesNotIntactGivenInternet: null,
        countedFrom: ["test"],
      },
      ablate: [],
    });
    expect(run.error).toBeNull();
    expect(run.blocksWithData).toStrictEqual(["atlas"]);
    expect(run.firstWatchBin).not.toBeNull();
    expect(run.firstConfirmedBin).toBeNull();
    expect(run.episodes.every((e) => !e.reachedConfirmed)).toBe(true);
  });
});
