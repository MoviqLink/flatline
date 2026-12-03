/** P1 and P2: a level needs an open episode, and a recovered zone stays quiet. */
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import type { ZoneResult } from "../types/zone-result.js";
import {
  BIN0,
  FRESH_WITNESSES,
  phaseObs,
  historyState,
  run,
  type Phase,
} from "../zone-update.testkit.js";
import type { ZoneEngineState } from "../zone-update.js";

const T = 300;

function play(phases: readonly Phase[]): ZoneResult[] {
  let state: ZoneEngineState = historyState();
  return phases.map((ph, i) => {
    const bin = BIN0 + i * T;
    const v = run(state, bin, phaseObs(bin, ph), { descriptors: FRESH_WITNESSES });
    state = v.state;
    return v.result;
  });
}

const phase = fc.constantFrom<Phase>("calm", "dark", "calm-no-fresh");
const recovery = fc
  .tuple(
    fc.integer({ min: 6, max: 12 }),
    fc.integer({ min: 8, max: 20 }),
    fc.array(fc.constantFrom<Phase>("calm", "calm-no-fresh"), { minLength: 8, maxLength: 30 }),
  )
  .map(([pre, dark, after]): Phase[] => [
    ...Array<Phase>(pre).fill("calm"),
    ...Array<Phase>(dark).fill("dark"),
    ...after,
  ]);

describe("episode and level", () => {
  it("P1: a result with a level other than none has an open episode", () => {
    fc.assert(
      fc.property(fc.array(phase, { minLength: 1, maxLength: 40 }), (phases) => {
        for (const r of play(phases)) {
          if (r.level !== "none") expect(r.episode.open).toBe(true);
        }
      }),
      { numRuns: 60 },
    );
  });
  it("P2: after the close, with no new evidence, every bin has level none and nothing opens", () => {
    fc.assert(
      fc.property(recovery, (phases) => {
        const results = play(phases);
        const close = results.findIndex(
          (r, i) => i > 0 && (results[i - 1]?.episode.open ?? false) && !r.episode.open,
        );
        if (close < 0) return;
        for (const r of results.slice(close)) {
          expect(r.level).toBe("none");
          expect(r.episode.open).toBe(false);
        }
      }),
      { numRuns: 60 },
    );
  });
  it("example: an outage that reaches the cap, then recovery and bins without a fresh baseline", () => {
    const phases: Phase[] = [
      ...Array<Phase>(8).fill("calm"),
      ...Array<Phase>(20).fill("dark"),
      ...Array<Phase>(12).fill("calm-no-fresh"),
    ];
    const results = play(phases);
    const opened = results.findIndex((r) => r.episode.open);
    const close = results.findIndex((r, i) => i > opened && !r.episode.open);
    expect(opened).toBeGreaterThanOrEqual(0);
    expect(close).toBeGreaterThan(opened);
    for (const r of results.slice(close)) expect(r.level).toBe("none");
  });
});
