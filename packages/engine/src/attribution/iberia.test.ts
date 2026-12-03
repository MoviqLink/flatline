/**
 * Piece 8 on the real Iberian fixture (design "The Iberian fixture, computed"). This test reads
 * the disk (it is a test, not engine source): Red Eléctrica `real` demand and the routing counts
 * of `reference/expected.json`. `reference/` and `fixtures/` are read, never written.
 */
/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { OBSERVATORY_WINDOW, sameDayBaseline, type WindowPoint } from "../baseline/same-day.js";
import { initialLevelState, levelStep, type LevelFilterState } from "../evidence/level-evidence.js";
import { loadSettings } from "../settings/settings.js";
import type { AttributionCounts } from "../types/witness.js";
import {
  INITIAL_ATTRIBUTION,
  attributionKind,
  attributionStep,
  type AttributionState,
} from "./sprt.js";
import {
  attributionCalibration,
  binWeight,
  gridDemandWeight,
  routesYesNo,
  yesNoWeights,
} from "./weights.js";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const readJson = (path: string): unknown => JSON.parse(readFileSync(join(root, path), "utf8"));

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

interface Expected {
  events: { zones: { routingMinOverNormal?: { v4Prefixes: number | null } }[] }[];
}
interface Demand {
  values: { timestamp: number; real: number | null }[];
}

/** What the validator does: count the 15 non-null ratios against the committed threshold. */
function routesCounts(): AttributionCounts {
  const expected = readJson("reference/expected.json") as Expected;
  const ratios = expected.events
    .flatMap((e) => e.zones.map((z) => z.routingMinOverNormal?.v4Prefixes ?? null))
    .filter((r): r is number => r !== null);
  const intact = ratios.filter((r) => r >= settings.routesIntactThreshold).length;
  return {
    routesIntactGivenPower: intact,
    routesNotIntactGivenPower: ratios.length - intact,
    routesIntactGivenInternet: null,
    routesNotIntactGivenInternet: null,
    countedFrom: ["reference/expected.json"],
  };
}

const ONSET = 1_745_836_380;
const FIRST_AFTER = 1_745_836_500; // 10:35:00Z, the first Bin fully after the onset

describe("routes counts read from reference/expected.json", () => {
  it("15 non-null ratios: 14 intact, 1 not; weights +0.5947 and -1.6740; uncalibrated", () => {
    const counts = routesCounts();
    expect(counts.routesIntactGivenPower).toBe(14);
    expect(counts.routesNotIntactGivenPower).toBe(1);
    const w = yesNoWeights(routesYesNo(counts), settings.attributionJeffreysPrior);
    if (!w.ok) throw new Error("weights");
    expect(w.value.pYesGivenPower).toBeCloseTo(0.90625, 10);
    expect(w.value.yes).toBeCloseTo(0.5947, 4);
    expect(w.value.no).toBeCloseTo(-1.674, 3);
    expect(attributionCalibration(counts)).toBe("uncalibrated");
  });
});

describe("Iberia, Red Eléctrica real demand", () => {
  const demand = readJson("fixtures/ree/iberia/demand.json") as Demand;
  const rows = demand.values.filter((r) => r.real !== null);
  const points: WindowPoint[] = rows.map((r) => ({ t: r.timestamp, v: r.real }));
  const outcome = sameDayBaseline(points, ONSET, OBSERVATORY_WINDOW, settings);
  if (outcome.status !== "ok") throw new Error("no baseline");
  const baseline = outcome.baseline;
  const counts = routesCounts();
  const w = yesNoWeights(routesYesNo(counts), settings.attributionJeffreysPrior);
  if (!w.ok) throw new Error("weights");
  const weights = { routes: w.value, battery: null };

  it("same-day baseline: median 28,173.5, spread 875.48, 54 rows", () => {
    expect(baseline.kind).toBe("same_day");
    expect(baseline.median).toBe(28_173.5);
    expect(baseline.spread).toBeCloseTo(875.48, 2);
  });

  it("first bin after the onset, filter at rest: z = -30.1, evidence 246.1, crosses at once", () => {
    const at = rows.find((r) => r.timestamp === FIRST_AFTER);
    expect(at?.real).toBe(1785);
    const s = levelStep(initialLevelState(settings), at?.real ?? null, baseline, settings, true);
    expect(s.z).toBeCloseTo(-30.142, 2);
    expect(s.evidence).toBeCloseTo(246.1, 0);
    const weight = binWeight([{ family: "grid", feedsAttribution: true, weight: s.evidence }]);
    const state = attributionStep(
      INITIAL_ATTRIBUTION,
      { bin: FIRST_AFTER, binWeight: weight, routesRatio: 0.895, batteryChange: false },
      weights,
      settings,
    );
    expect(attributionKind(state)).toBe("electrical");
    expect(state.statistic).toBe(settings.sprtUpper);
    expect(state.decidedAt).toBe(FIRST_AFTER);
    expect(state.routes).toBe("not_intact");
  });

  it("filter run over the earlier rows 22:00 to 10:30: evidence 232.6, same answer, same bin", () => {
    let f: LevelFilterState = initialLevelState(settings);
    for (const r of rows.filter((x) => x.timestamp < FIRST_AFTER)) {
      f = levelStep(f, r.real, baseline, settings, false).state;
    }
    expect(f.x).toBeCloseTo(-1.358, 2);
    let state: AttributionState = INITIAL_ATTRIBUTION;
    const after = rows.filter((x) => x.timestamp >= FIRST_AFTER).slice(0, 4);
    const evidences: number[] = [];
    for (const r of after) {
      const s = levelStep(f, r.real, baseline, settings, true);
      f = s.state;
      evidences.push(s.evidence);
      const weight = gridDemandWeight([{ evidence: true, value: s.evidence }]);
      state = attributionStep(
        state,
        { bin: r.timestamp, binWeight: weight, routesRatio: null, batteryChange: false },
        weights,
        settings,
      );
    }
    expect(evidences[0]).toBeCloseTo(232.6, 0);
    expect(evidences.every((e) => e > 200)).toBe(true);
    expect(state.decided).toBe("electrical");
    expect(state.decidedAt).toBe(FIRST_AFTER);
    expect(state.statistic).toBe(settings.sprtUpper);
  });

  it("routes alone on the same Episode (Spain 0.895) stay undetermined", () => {
    let state: AttributionState = INITIAL_ATTRIBUTION;
    for (const r of rows.filter((x) => x.timestamp >= FIRST_AFTER)) {
      state = attributionStep(
        state,
        { bin: r.timestamp, binWeight: 0, routesRatio: 0.895, batteryChange: false },
        weights,
        settings,
      );
    }
    expect(attributionKind(state)).toBe("undetermined");
    expect(state.statistic).toBeCloseTo(-1.674, 3);
  });
});
