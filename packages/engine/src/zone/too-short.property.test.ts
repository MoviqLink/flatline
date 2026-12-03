/** P5: a level family whose same-day baseline is too short is out, and its CUSUM is held. */
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  BIN0,
  FRESH_LEVEL,
  FRESH_WITNESSES,
  historyState,
  levelObs,
  phaseObs,
  run,
} from "../zone-update.testkit.js";
import type { ZoneEngineState } from "../zone-update.js";

const FAMILY = FRESH_LEVEL.family;

describe("a level family with a baseline too short", () => {
  it("P5: it is listed as too short, not used, not supporting, and its CUSUM is held", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 2000 }), { minLength: 5, maxLength: 20 }),
        (values) => {
          let state: ZoneEngineState = historyState();
          let held = state.core.families[FAMILY]?.cusum ?? 0;
          values.forEach((v, i) => {
            const bin = BIN0 + i * 300;
            const obs = [
              ...phaseObs(bin, "calm").filter((o) => !(o.kind === "level" && o.family === FAMILY)),
              levelObs(FAMILY, "bgp", bin, v),
            ];
            const out = run(state, bin, obs, { descriptors: FRESH_WITNESSES });
            const r = out.result;
            if (r.witnesses.baselineTooShort.includes(FAMILY)) {
              expect(r.witnesses.used).not.toContain(FAMILY);
              expect(r.supportingFamilies).not.toContain(FAMILY);
              expect(out.state.core.families[FAMILY]?.cusum ?? 0).toBe(held);
            }
            held = out.state.core.families[FAMILY]?.cusum ?? 0;
            state = out.state;
          });
        },
      ),
      { numRuns: 40 },
    );
  });
  it("example: six points in the window pass the count rule but cover too little", () => {
    let state: ZoneEngineState = historyState();
    let last = null as null | ReturnType<typeof run>;
    for (let i = 0; i < 12; i++) {
      const bin = BIN0 + i * 300;
      const obs = [
        ...phaseObs(bin, "calm").filter((o) => !(o.kind === "level" && o.family === FAMILY)),
        levelObs(FAMILY, "bgp", bin, 500 + (i % 2)),
      ];
      last = run(state, bin, obs, { descriptors: FRESH_WITNESSES });
      state = last.state;
    }
    expect(last?.result.witnesses.baselineTooShort).toContain(FAMILY);
  });
});
