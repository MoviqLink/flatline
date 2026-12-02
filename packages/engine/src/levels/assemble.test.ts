import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import { assembleZoneResult } from "./assemble.js";
import type { AssembleInput } from "./assemble.js";
import { factBuilder } from "./facts.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

const interval = { lower: 0.11, upper: 0.19, intervalWidened: false, fullRangeNoBetaFit: false };

function input(over: Partial<AssembleInput> = {}): AssembleInput {
  return {
    zone: "ES",
    bin: 1_745_823_600,
    retrievedAt: 1_745_824_000,
    pOutage: 0.93,
    zoneStatistic: settings.onsetThreshold + 5,
    blockStatistics: { atlas: 9, ioda: 8 },
    episode: { open: true, openedAt: 1_745_823_000, recovering: false },
    attribution: {
      kind: "undetermined",
      statistic: 0,
      lowerThreshold: -2,
      upperThreshold: 2,
      decidedAt: null,
      attributionCalibration: "uncalibrated",
    },
    fusedDarkShare: 0.15,
    fusedInterval: interval,
    fusedSourceIds: ["ripe-atlas", "ioda"],
    families: { atlas: { mean: 0.15, interval, sourceIds: ["ripe-atlas"] } },
    disagreements: [],
    population: 1_000_000,
    durationHours: 4,
    official: null,
    provisional: false,
    hindsight: false,
    baselines: { atlas: { kind: "hour_of_week", weeks: 8 } },
    witnesses: {
      used: ["atlas"],
      stale: [],
      unreachable: [],
      noBaseline: [],
      baselineTooShort: [],
      noSpread: [],
      routesStatus: "no_data",
    },
    creditLines: ["Credit A"],
    supportingFamilies: ["atlas"],
    ...over,
  };
}

describe("assembleZoneResult", () => {
  it("returns every figure as an inferred Fact with sorted sources and the given times", () => {
    const r = assembleZoneResult(input(), settings);
    if (!r.ok) throw new Error("expected ok");
    const z = r.value;
    expect(z.level).toBe("confirmed");
    expect(z.alert).toBe(true);
    expect(z.kindLabel).toBe("Disruption, cause undetermined");
    expect(z.pOutage).toEqual({
      value: 0.93,
      unit: "probability",
      sourceId: ["ioda", "ripe-atlas"],
      observedAt: 1_745_823_600,
      retrievedAt: 1_745_824_000,
      certainty: "inferred",
    });
    expect(z.fusedDarkShareInterval.lower?.value).toBe(0.11);
    expect(z.magnitude?.value).toBeCloseTo(5.778151, 5);
    expect(z.magnitude?.unit).toBe("log10 person-hours");
    expect(z.magnitudeCalibration).toBe("uncalibrated");
    expect(z.supportingBlocks).toEqual(["atlas", "ioda"]);
  });

  it("has no kind and no label at level none, and says so when no witness is used", () => {
    const r = assembleZoneResult(
      input({
        zoneStatistic: 0,
        blockStatistics: {},
        witnesses: { ...input().witnesses, used: [] },
      }),
      settings,
    );
    if (!r.ok) throw new Error("expected ok");
    expect(r.value.level).toBe("none");
    expect(r.value.kind).toBeNull();
    expect(r.value.kindLabel).toBeNull();
    expect(r.value.note).toBe("No witnesses here");
  });

  it("has no kind and no label at watch, but still reports the attribution figures", () => {
    const r = assembleZoneResult(input({ blockStatistics: { atlas: 40 } }), settings);
    if (!r.ok) throw new Error("expected ok");
    expect(r.value.level).toBe("watch");
    expect(r.value.kind).toBeNull();
    expect(r.value.kindLabel).toBeNull();
    expect(r.value.attribution.kind).toBe("undetermined");
    expect(r.value.attribution.upperThreshold).toBe(2);
  });

  it("has no magnitude without a population, and carries the reason", () => {
    const r = assembleZoneResult(input({ population: null }), settings);
    if (!r.ok) throw new Error("expected ok");
    expect(r.value.magnitude).toBeNull();
    expect(r.value.magnitudeInterval).toBeNull();
    expect(r.value.magnitudeMissingReason).toBe("population_missing");
  });

  it("carries the official source id when calibrated", () => {
    const r = assembleZoneResult(input({ official: { sourceId: "ree" } }), settings);
    if (!r.ok) throw new Error("expected ok");
    expect(r.value.magnitudeCalibration).toBe("calibrated");
    expect(r.value.magnitude?.sourceId).toEqual(["ioda", "ree", "ripe-atlas"]);
  });

  it("returns a typed error for a share outside 0..1 and never clamps", () => {
    const r = assembleZoneResult(input({ pOutage: 1.2 }), settings);
    expect(r).toEqual({
      ok: false,
      error: { code: "out_of_range", path: "value", unit: "probability" },
    });
  });
});

describe("factBuilder", () => {
  it("keeps a Red Eléctrica value as published, under its own id and last-update date", () => {
    const b = factBuilder(1_000_200, 1_000_900);
    const f = b.fact(23_456.7, "megawatts", ["ree"], "official", 1_000_500);
    expect(f).toEqual({
      value: 23_456.7,
      unit: "megawatts",
      sourceId: ["ree"],
      observedAt: 1_000_200,
      retrievedAt: 1_000_500,
      certainty: "official",
    });
    expect(b.error()).toBeNull();
  });
});
