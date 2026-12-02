import { describe, expect, it } from "vitest";

import { levelEvidence } from "./evidence/level-evidence.js";
import { lnBinomialPmf } from "./evidence/device-evidence.js";
import { restingState } from "./p-outage/hidden-markov.js";
import {
  ATLAS,
  BIN0,
  GRID,
  IODA,
  ROUTING,
  WITNESSES,
  deviceObs,
  historyState,
  levelObs,
  levelSpread,
  run,
  settings,
} from "./zone-update.testkit.js";
import { createZoneState, updateZone } from "./zone-update.js";
import type { ZoneEngineState } from "./zone-update.js";

const T = 300;
const SPREAD = levelSpread(1000);
const normal = (bin: number, k = 1) => [
  deviceObs(ATLAS.family, bin, 100, k),
  levelObs(IODA.family, "ping", bin, 5000),
  levelObs(GRID.family, "Load", bin, 1000),
];
const outage = (bin: number) => [
  deviceObs(ATLAS.family, bin, 100, 60),
  levelObs(IODA.family, "ping", bin, 5000 - 20 * SPREAD),
  levelObs(GRID.family, "Load", bin, 1000 - 20 * SPREAD),
];

/** ln of the integral over the dark share d of Binomial(k; n, p0 + d (1 - p0)), by Simpson's rule. */
function simpsonEvidence(n: number, k: number, p0: number): number {
  const steps = 4000;
  const f = (d: number): number => Math.exp(lnBinomialPmf(k, n, p0 + d * (1 - p0)));
  let sum = f(0) + f(1);
  for (let i = 1; i < steps; i += 1) sum += f(i / steps) * (i % 2 === 1 ? 4 : 2);
  return Math.log(sum / (3 * steps)) - lnBinomialPmf(k, n, p0);
}

describe("the first update of a zone with no history", () => {
  it("says no baseline, weighs nothing and stays at the resting probability", () => {
    const r = run(null, BIN0, normal(BIN0, 60));
    const z = r.result;
    expect(z.level).toBe("none");
    expect(z.witnesses.used).toEqual([]);
    expect(z.witnesses.noBaseline).toEqual([GRID.family, IODA.family, ATLAS.family]);
    expect(z.note).toBe("No witnesses here");
    expect(r.state.core.logOdds).toBeCloseTo(restingState(settings).logOdds, 12);
    expect(r.rejected).toEqual([]);
  });

  it("uses the same-day window once four bins exist and says so", () => {
    let last = run(null, BIN0, normal(BIN0));
    for (let i = 1; i <= 4; i += 1) {
      last = run(last.state, BIN0 + i * T, normal(BIN0 + i * T));
    }
    expect(last.result.baselines[ATLAS.family]).toEqual({ kind: "same_day", weeks: 0 });
    expect(last.result.witnesses.used).toContain(ATLAS.family);
  });
});

describe("a short synthetic outage through every piece", () => {
  const bins = [0, 1, 2, 3, 4, 5].map((i) => BIN0 + i * T);
  const rows = (() => {
    let state: ZoneEngineState | null = historyState();
    return bins.map((bin, i) => {
      const obs = i < 4 ? normal(bin) : outage(bin);
      const extra = [
        { kind: "routes" as const, family: ROUTING.family, zone: "ES", bin, ratio: 1 },
      ];
      const r = run(state, bin, [...obs, ...extra], { population: 1_000_000 });
      state = r.state;
      return r;
    });
  })();

  it("piece 3 and 7 at bin 0: zone evidence is the sum of the block evidence, by hand", () => {
    const p0 = 96.5 / 9601;
    const level0 = levelEvidence(0, settings.levelDropScale);
    expect(level0).toBeCloseTo(Math.log(Math.sqrt(2 * Math.PI) / 10) + Math.log(0.5), 9);
    const expected = restingState(settings).logOdds + simpsonEvidence(100, 1, p0) + 2 * level0;
    expect(rows[0]?.state.core.logOdds).toBeCloseTo(expected, 8);
    expect(rows[0]?.result.level).toBe("none");
    expect(rows[0]?.result.baselines[ATLAS.family]).toEqual({ kind: "hour_of_week", weeks: 8 });
  });

  it("stays quiet in the four normal bins", () => {
    for (const r of rows.slice(0, 4)) {
      expect(r.result.level).toBe("none");
      expect(r.result.episode.open).toBe(false);
      expect(r.result.kind).toBeNull();
    }
    expect(rows[3]?.result.pOutage.value).toBeLessThan(0.001);
  });

  it("opens an Episode and confirms in the first outage bin, with the kind from the grid", () => {
    const z = rows[4]?.result;
    expect(z?.level).toBe("confirmed");
    expect(z?.alert).toBe(true);
    expect(z?.episode).toEqual({ open: true, openedAt: bins[4], recovering: false });
    expect(z?.supportingBlocks).toEqual(["atlas", "grid-operator", "ioda"]);
    expect(z?.kind).toBe("electrical");
    expect(z?.kindLabel).toBe("Power outage");
    expect(z?.attribution.decidedAt).toBe(bins[4]);
    expect(z?.attribution.statistic).toBe(settings.sprtUpper);
    expect(z?.pOutage.value).toBeGreaterThan(0.999);
    expect(z?.witnesses.routesStatus).toBe("intact");
  });

  it("cuts the dark share memory when the Episode opens: 60 of 100 gives 60.5 / 101", () => {
    const z = rows[4]?.result;
    expect(z?.fusedDarkShare.value).toBeCloseTo(60.5 / 101, 12);
    expect(z?.familyDarkShares[ATLAS.family]?.mean.value).toBeCloseTo(60.5 / 101, 12);
    expect(z?.magnitude?.value).toBeCloseTo(Math.log10(1_000_000 * (60.5 / 101) * (300 / 3600)), 9);
    expect(z?.magnitudeCalibration).toBe("uncalibrated");
  });

  it("freezes the level filter and the memory while the Episode is open", () => {
    const filter = (i: number) => rows[i]?.state.core.families[IODA.family]?.signals["ping"];
    expect(filter(4)?.filter).toEqual(filter(3)?.filter);
    expect(filter(5)?.filter).toEqual(filter(3)?.filter);
    expect(filter(5)?.memory.pending?.bins.length).toBe(filter(4)?.memory.pending?.bins.length);
    const frozen = rows[5]?.state.core.frozenBaselines;
    expect(Object.keys(frozen ?? {}).sort()).toEqual([
      `${GRID.family}|Load`,
      `${IODA.family}|ping`,
      ATLAS.family,
    ]);
  });

  it("keeps the verdict while the Episode is open", () => {
    expect(rows[5]?.result.level).toBe("confirmed");
    expect(rows[5]?.result.attribution.statistic).toBe(settings.sprtUpper);
    expect(rows[5]?.result.provisional).toBe(true);
  });
});

describe("a source that cannot be reached is not evidence of an outage", () => {
  it("gives zero evidence, is listed as unreachable and changes nothing else", () => {
    const quiet = run(historyState(), BIN0, [...normal(BIN0).slice(1)]);
    const dead = run(historyState(), BIN0, [...normal(BIN0, 60)], { unreachable: [ATLAS.family] });
    expect(dead.result.witnesses.unreachable).toEqual([ATLAS.family]);
    expect(dead.result.witnesses.used).not.toContain(ATLAS.family);
    expect(dead.result.level).toBe("none");
    expect(dead.result.pOutage).toEqual(quiet.result.pOutage);
    expect(dead.state.core.logOdds).toBe(quiet.state.core.logOdds);
  });

  it("lists a source with an old newest observation as stale, with zero evidence", () => {
    const prior = historyState();
    const atlas = prior.core.families[ATLAS.family];
    if (atlas === undefined) throw new Error("no atlas");
    const core = {
      ...prior.core,
      families: { ...prior.core.families, [ATLAS.family]: { ...atlas, newestAt: BIN0 - 5000 } },
    };
    const r = run(
      { ...prior, core, window: { ...prior.window, snapshot: core } },
      BIN0,
      normal(BIN0).slice(1),
    );
    expect(r.result.witnesses.stale).toEqual([ATLAS.family, ROUTING.family]);
    expect(r.result.level).toBe("none");
  });

  it("still returns a result for a zone with no witness at all", () => {
    const r = run(null, BIN0, [], {});
    expect(r.result.note).toBe("No witnesses here");
    expect(r.result.witnesses.stale).toEqual(WITNESSES.map((w) => w.family).sort());
  });
});

describe("typed errors", () => {
  const base = {
    zone: "ES",
    observations: [],
    settings,
    counts: {
      routesIntactGivenPower: 0,
      routesNotIntactGivenPower: 0,
      routesIntactGivenInternet: null,
      routesNotIntactGivenInternet: null,
      countedFrom: [],
    },
    bin: BIN0,
    retrievedAt: 1,
    prior: createZoneState("ES", BIN0),
  };
  it("names a duplicate Family, an incomplete descriptor and an unknown Family", () => {
    expect(updateZone({ ...base, descriptors: [ATLAS, ATLAS] })).toEqual({
      ok: false,
      error: { code: "duplicate_family", family: ATLAS.family },
    });
    const bad = { ...ATLAS, block: "" };
    expect(updateZone({ ...base, descriptors: [bad] })).toEqual({
      ok: false,
      error: { code: "incomplete_descriptor", family: ATLAS.family, missing: ["block"] },
    });
    const o = deviceObs("nope", BIN0, 1, 0);
    expect(updateZone({ ...base, descriptors: [ATLAS], observations: [o] })).toEqual({
      ok: false,
      error: { code: "unknown_family", family: "nope" },
    });
  });
  it("returns a typed error for a non-finite value and throws nothing", () => {
    const o = levelObs(IODA.family, "ping", BIN0, Number.NaN);
    const r = updateZone({ ...base, descriptors: [IODA], observations: [o] });
    expect(r).toEqual({
      ok: false,
      error: { code: "non_finite_input", path: "observations[0].value" },
    });
  });
});
