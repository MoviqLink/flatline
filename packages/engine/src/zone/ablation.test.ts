import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { ABLATABLE_PIECES, ABLATION_NEUTRAL } from "./ablation.js";
import type { AblatablePiece } from "./ablation.js";
import { updateZone } from "../zone-update.js";
import type { ZoneUpdate } from "../zone-update.js";
import {
  BIN0,
  COUNTS,
  RETRIEVED,
  WITNESSES,
  ZONE,
  deviceObs,
  historyState,
  levelObs,
  settings,
} from "../zone-update.testkit.js";
import type { ZoneEngineState } from "./types.js";

/** A short outage: 80 of 100 probes silent, the active probing and the demand series fall. */
function run(ablate: readonly AblatablePiece[] | undefined, bins = 10, k = 80): ZoneUpdate {
  let state: ZoneEngineState | null = historyState();
  let last: ZoneUpdate | null = null;
  for (let i = 0; i < bins; i += 1) {
    const bin = BIN0 + i * 300;
    const r = updateZone({
      zone: ZONE,
      descriptors: WITNESSES,
      observations: [
        deviceObs("ripe-atlas-probes", bin, 100, k),
        levelObs("ioda-active-probing", "ping", bin, 1000),
        levelObs("grid", "Load", bin, 100),
      ],
      settings,
      counts: COUNTS,
      bin,
      retrievedAt: RETRIEVED,
      prior: state,
      ...(ablate === undefined ? {} : { ablate }),
    });
    if (!r.ok) throw new Error(JSON.stringify(r.error));
    state = r.value.state;
    last = r.value;
  }
  if (last === null) throw new Error("no bins");
  return last;
}

describe("ablation of one piece (Requirement 26.12, 26.13)", () => {
  it("names a neutral version for each of the nine pieces", () => {
    expect(ABLATABLE_PIECES).toHaveLength(9);
    for (const p of ABLATABLE_PIECES) expect(ABLATION_NEUTRAL[p].length).toBeGreaterThan(10);
  });

  it("the outage is confirmed by the detector as it is", () => {
    const r = run(undefined).result;
    expect(r.level).toBe("confirmed");
    expect(r.pOutage.value).toBeGreaterThan(0.5);
  });

  it("an empty list leaves the output as it was (property)", () => {
    // **Validates: Requirements 26.12**
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), (k) => {
        expect(run([], 3, k)).toStrictEqual(run(undefined, 3, k));
      }),
      { numRuns: 20 },
    );
  });

  it("onset: the Evidence fed to the CUSUM is 0, so no level is ever reached", () => {
    const u = run(["onset"]);
    expect(u.result.level).toBe("none");
    expect(u.state.core.view?.zoneStatistic).toBe(0);
  });

  it("hidden-markov: E is 0 in every bin, so P(outage) stays at its resting value", () => {
    const u = run(["hidden-markov"]);
    expect(u.result.pOutage.value).toBeCloseTo(settings.restingProbability, 6);
    expect(u.result.level).toBe("confirmed");
  });

  it("attribution: every weight is 0, so the kind stays undetermined", () => {
    const u = run(["attribution"]);
    expect(u.result.attribution.kind).toBe("undetermined");
    expect(u.result.attribution.statistic).toBe(0);
  });

  it("family-dark-share: the Jeffreys prior alone, 0 silent of n", () => {
    const u = run(["family-dark-share"]);
    expect(u.result.fusedDarkShare.value).toBeCloseTo(0.5 / 101, 9);
  });

  it("baseline: one global constant for a level signal, so a drop from the median is not a drop", () => {
    const real = run(undefined).state.core.families["ioda-active-probing"];
    const neutral = run(["baseline"]).state.core.families["ioda-active-probing"];
    expect(real?.cusum).toBeGreaterThan(0);
    expect(neutral?.cusum).toBe(0);
  });

  it("late-data: a late delivery is dropped and not replayed", () => {
    const first = run(undefined, 3);
    const lateArgs = {
      zone: ZONE,
      descriptors: WITNESSES,
      observations: [levelObs("grid", "Load", BIN0 + 300, 5)],
      settings,
      counts: COUNTS,
      bin: BIN0 + 3 * 300,
      retrievedAt: RETRIEVED,
      prior: first.state,
    };
    const replayed = updateZone(lateArgs);
    const dropped = updateZone({ ...lateArgs, ablate: ["late-data"] });
    const none = updateZone({ ...lateArgs, observations: [], ablate: ["late-data"] });
    expect(replayed.ok && dropped.ok && none.ok).toBe(true);
    if (replayed.ok && dropped.ok && none.ok) {
      expect(dropped.value.rejected).toHaveLength(0);
      expect(dropped.value.state).toStrictEqual(none.value.state);
      expect(replayed.value.state).not.toStrictEqual(none.value.state);
    }
  });
});
