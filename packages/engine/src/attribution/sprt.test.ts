/**
 * Piece 8 hand examples (design "Piece 8: Attribution"): the routes weights from the reference
 * counts, the two thresholds, absorption, and routes alone staying below a threshold.
 */
import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import type { AttributionCounts } from "../types/witness.js";
import {
  INITIAL_ATTRIBUTION,
  attributionKind,
  attributionStep,
  attributionView,
  type AttributionInput,
  type AttributionState,
  type AttributionWeights,
} from "./sprt.js";
import {
  attributionCalibration,
  batteryChanged,
  binWeight,
  frequencyWeight,
  gridDemandWeight,
  routesStatus,
  routesYesNo,
  yesNoWeights,
} from "./weights.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

/** 15 non-null v4Prefixes ratios of reference/expected.json: 14 intact, 1 not (Spain, 0.895). */
const referenceCounts: AttributionCounts = {
  routesIntactGivenPower: 14,
  routesNotIntactGivenPower: 1,
  routesIntactGivenInternet: null,
  routesNotIntactGivenInternet: null,
  countedFrom: ["reference/expected.json"],
};

const routes = yesNoWeights(routesYesNo(referenceCounts), settings.attributionJeffreysPrior);
if (!routes.ok) throw new Error("routes weights");
const weights: AttributionWeights = { routes: routes.value, battery: null };

const bin = (n: number) => 1_745_836_500 + 300 * n;
const input = (n: number, binW = 0, ratio: number | null = null): AttributionInput => ({
  bin: bin(n),
  binWeight: binW,
  routesRatio: ratio,
  batteryChange: false,
});
const step = (s: AttributionState, i: AttributionInput) => attributionStep(s, i, weights, settings);

describe("thresholds and routes weights", () => {
  it("thresholds are ±ln 99", () => {
    expect(settings.sprtUpper).toBeCloseTo(4.59512, 5);
    expect(settings.sprtLower).toBeCloseTo(-4.59512, 5);
  });

  it("Jeffreys counts 14 intact, 1 not: 14.5 / 16, one half on the internet side", () => {
    expect(weights.routes.pYesGivenPower).toBeCloseTo(0.90625, 10);
    expect(weights.routes.pYesGivenInternet).toBe(0.5);
    expect(weights.routes.yes).toBeCloseTo(0.5947, 4);
    expect(weights.routes.no).toBeCloseTo(-1.674, 3);
  });

  it("no counts at all: both sides one half, weight zero", () => {
    const w = yesNoWeights(
      { yesGivenPower: 0, noGivenPower: 0, yesGivenInternet: null, noGivenInternet: null },
      0.5,
    );
    expect(w.ok && w.value.yes).toBe(0);
    expect(w.ok && w.value.no).toBe(0);
  });

  it("negative or non-finite counts are refused", () => {
    const w = yesNoWeights(
      { yesGivenPower: -1, noGivenPower: 0, yesGivenInternet: null, noGivenInternet: null },
      0.5,
    );
    expect(w.ok).toBe(false);
  });

  it("routes are intact at the threshold of the settings (0.90) and not below", () => {
    expect(settings.routesIntactThreshold).toBe(0.9);
    expect(routesStatus(0.9, 0.9)).toBe("intact");
    expect(routesStatus(0.895, 0.9)).toBe("not_intact");
    expect(routesStatus(null, 0.9)).toBe("no_data");
  });
});

describe("the sequential test", () => {
  it("starts at zero and stays undetermined between the thresholds", () => {
    expect(INITIAL_ATTRIBUTION.statistic).toBe(0);
    expect(attributionKind(INITIAL_ATTRIBUTION)).toBe("undetermined");
    const s = step(step(INITIAL_ATTRIBUTION, input(0, 1.5)), input(1, 2));
    expect(s.statistic).toBeCloseTo(3.5, 12);
    expect(attributionKind(s)).toBe("undetermined");
  });

  it("hand example: 1.5 + 2 + 1.5 crosses 4.595 at the third bin, is held there and absorbed", () => {
    let s = INITIAL_ATTRIBUTION;
    for (const [i, w] of [1.5, 2, 1.5].entries()) s = step(s, input(i, w));
    expect(s.statistic).toBe(settings.sprtUpper);
    expect(s.decided).toBe("electrical");
    expect(s.decidedAt).toBe(bin(2));
    const later = step(step(s, input(3, -100)), input(4, -100));
    expect(later.statistic).toBe(settings.sprtUpper);
    expect(attributionKind(later)).toBe("electrical");
    expect(later.decidedAt).toBe(bin(2));
  });

  it("hand example: -3 then -2 crosses the lower threshold, kind internet_disruption", () => {
    const s = step(step(INITIAL_ATTRIBUTION, input(0, -3)), input(1, -2));
    expect(s.statistic).toBe(settings.sprtLower);
    expect(attributionKind(s)).toBe("internet_disruption");
    expect(s.decidedAt).toBe(bin(1));
  });

  it("routes count once per Episode and are never added twice", () => {
    let s = step(INITIAL_ATTRIBUTION, input(0, 0, 0.95));
    expect(s.statistic).toBeCloseTo(0.5947, 4);
    expect(s.routes).toBe("intact");
    for (let i = 1; i < 6; i++) s = step(s, input(i, 0, i % 2 === 0 ? 0.95 : 0.5));
    expect(s.statistic).toBeCloseTo(0.5947, 4);
    expect(s.routes).toBe("intact");
  });

  it("routes alone cannot cross a threshold: |+0.595| and |-1.674| are below 4.595", () => {
    const up = Math.abs(weights.routes.yes);
    const down = Math.abs(weights.routes.no);
    expect(up).toBeLessThan(settings.sprtUpper);
    expect(down).toBeLessThan(settings.sprtUpper);
    for (const ratio of [0.997, 0.895, 0.1, 0]) {
      let s = INITIAL_ATTRIBUTION;
      for (let i = 0; i < 40; i++) s = step(s, input(i, 0, ratio));
      expect(attributionKind(s)).toBe("undetermined");
      expect(Math.abs(s.statistic)).toBeLessThan(settings.sprtUpper);
    }
  });

  it("an Episode seen only by internet witnesses stays undetermined, however loud they are", () => {
    const loud = binWeight([
      { family: "ripe-atlas-probes", feedsAttribution: false, weight: 500 },
      { family: "ioda-bgp", feedsAttribution: false, weight: -500 },
    ]);
    let s = INITIAL_ATTRIBUTION;
    for (let i = 0; i < 20; i++) s = step(s, input(i, loud));
    expect(s.statistic).toBe(0);
    expect(attributionKind(s)).toBe("undetermined");
  });

  it("a new Episode starts a new test at zero", () => {
    const decided = step(INITIAL_ATTRIBUTION, input(0, 99));
    expect(decided.decided).toBe("electrical");
    expect(INITIAL_ATTRIBUTION.statistic).toBe(0);
    expect(attributionKind(INITIAL_ATTRIBUTION)).toBe("undetermined");
  });

  it("a non-finite weight adds zero", () => {
    const s = step(INITIAL_ATTRIBUTION, input(0, Number.NaN));
    expect(s.statistic).toBe(0);
  });
});

describe("calibration, view and the other weights", () => {
  it("is uncalibrated while the reference counts hold no internet-only Event", () => {
    expect(attributionCalibration(referenceCounts)).toBe("uncalibrated");
    expect(
      attributionCalibration({
        ...referenceCounts,
        routesIntactGivenInternet: 1,
        routesNotIntactGivenInternet: 2,
      }),
    ).toBe("calibrated");
  });

  it("the view carries the statistic, both thresholds, the calibration and the routes threshold", () => {
    const view = attributionView(INITIAL_ATTRIBUTION, settings, "uncalibrated");
    expect(view).toStrictEqual({
      kind: "undetermined",
      statistic: 0,
      lowerThreshold: settings.sprtLower,
      upperThreshold: settings.sprtUpper,
      decidedAt: null,
      attributionCalibration: "uncalibrated",
      routesIntactThreshold: 0.9,
      routes: "no_data",
    });
  });

  it("grid demand is the mean evidence of the flagged signals; frequency only for served zones", () => {
    expect(
      gridDemandWeight([
        { evidence: true, value: 300 },
        { evidence: true, value: 100 },
        { evidence: true, value: null },
        { evidence: false, value: 9999 },
      ]),
    ).toBe(200);
    expect(frequencyWeight("ES", ["ES", "PT"], 6)).toBe(6);
    expect(frequencyWeight("FR", ["ES", "PT"], 6)).toBe(0);
    expect(frequencyWeight("ES", ["ES"], null)).toBe(0);
  });

  it("a battery change counts once and weighs yes; charging, unreadable or none weigh zero", () => {
    const counts = { yesGivenPower: 9, noGivenPower: 1, yesGivenInternet: 1, noGivenInternet: 9 };
    const b = yesNoWeights(counts, 0.5);
    if (!b.ok) throw new Error("battery weights");
    const w: AttributionWeights = { routes: weights.routes, battery: b.value };
    const change = [{ deviceId: "a", readable: true, wasCharging: true, charging: false }];
    const still = [{ deviceId: "a", readable: true, wasCharging: true, charging: true }];
    const blind = [{ deviceId: "a", readable: false, wasCharging: true, charging: false }];
    expect(batteryChanged(change)).toBe(true);
    expect(batteryChanged(still)).toBe(false);
    expect(batteryChanged(blind)).toBe(false);
    expect(batteryChanged([])).toBe(false);
    const on = { ...input(0), batteryChange: true };
    const once = attributionStep(INITIAL_ATTRIBUTION, on, w, settings);
    expect(once.statistic).toBeCloseTo(Math.log(9.5 / 1.5), 10);
    expect(once.statistic).toBeGreaterThan(0);
    expect(attributionStep(once, on, w, settings).statistic).toBe(once.statistic);
    expect(attributionStep(INITIAL_ATTRIBUTION, input(0), w, settings).statistic).toBe(0);
  });
});
