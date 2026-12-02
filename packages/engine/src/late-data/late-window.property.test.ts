import fc from "fast-check";
import { describe, it, expect } from "vitest";

import { BIN_SECONDS } from "../baseline/slot.js";
import { advanceWindow, createLateWindow, recordObservation } from "./late-window.js";
import type { LateObservation, LateWindow } from "./late-window.js";
import { toyStart, toyStep } from "./late-window.toy.js";
import type { ToyState } from "./late-window.toy.js";

const settings = { lateWindowBins: 4 };
const at = (i: number): number => i * BIN_SECONDS;

interface Planned {
  readonly obs: LateObservation<number>;
  readonly delay: number;
}
interface Run {
  window: LateWindow<ToyState, number>;
  state: ToyState;
}

const plan = fc
  .integer({ min: 2, max: 12 })
  .chain((bins) =>
    fc.tuple(
      fc.constant(bins),
      fc.array(
        fc.record({
          bin: fc.integer({ min: 1, max: bins }),
          id: fc.constantFrom("a", "b"),
          k: fc.integer({ min: 0, max: 3 }),
          delay: fc.integer({ min: 0, max: settings.lateWindowBins - 1 }),
        }),
        { maxLength: 14 },
      ),
    ),
  )
  .map(([bins, items]) => {
    const seen = new Set<string>();
    const planned: Planned[] = [];
    for (const it of items) {
      const key = `${it.bin}${it.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const obs = { family: "probes", bin: at(it.bin), id: it.id, value: it.k };
      planned.push({ obs, delay: Math.min(it.delay, bins - it.bin) });
    }
    return { bins, planned };
  });

/** Scores bins 1..bins; an observation with delay d arrives after bin (bin + d) was scored. */
function deliver(bins: number, planned: readonly Planned[], late: boolean): Run {
  let run: Run = { window: createLateWindow(toyStart, at(1)), state: toyStart };
  for (let i = 1; i <= bins; i++) {
    const onBin = planned.filter((p) => p.obs.bin === at(i) && (!late || p.delay === 0));
    const r = advanceWindow(
      run.window,
      run.state,
      at(i),
      onBin.map((p) => p.obs),
      toyStep,
      settings,
    );
    run = { window: r.window, state: r.state };
    if (!late) continue;
    for (const p of planned.filter(
      (x) => x.delay > 0 && x.obs.bin + x.delay * BIN_SECONDS === at(i),
    )) {
      const r2 = recordObservation(run.window, run.state, p.obs, toyStep);
      expect(r2.accepted).toBe(true);
      run = { window: r2.window, state: r2.state };
    }
  }
  return run;
}

describe("late window properties", () => {
  it("Property 11: delivering late and replaying matches delivering on time", () => {
    // **Validates: Requirements 16.4, 24.1**
    fc.assert(
      fc.property(plan, ({ bins, planned }) => {
        const onTime = deliver(bins, planned, false);
        const late = deliver(bins, planned, true);
        expect(late.state).toEqual(onTime.state);
        expect(late.window).toEqual(onTime.window);
      }),
    );
  });

  it("replaying a bin that did not change leaves the snapshot and the state unchanged", () => {
    // **Validates: Requirements 16.2, 16.7**
    fc.assert(
      fc.property(plan, ({ bins, planned }) => {
        const run = deliver(bins, planned, false);
        const stored = Object.values(run.window.observations);
        for (const o of stored) {
          const r = recordObservation(run.window, run.state, o, toyStep);
          expect(r.accepted).toBe(true);
          expect(r.window.snapshot).toEqual(run.window.snapshot);
          expect(r.state).toEqual(run.state);
        }
      }),
    );
  });

  it("delivering twice equals delivering once", () => {
    // **Validates: Requirements 16.7**
    fc.assert(
      fc.property(plan, fc.integer({ min: 0, max: 3 }), ({ bins, planned }, k) => {
        const run = deliver(bins, planned, false);
        const o: LateObservation<number> = {
          family: "probes",
          bin: run.window.windowStart,
          id: "z",
          value: k,
        };
        const once = recordObservation(run.window, run.state, o, toyStep);
        if (!once.accepted) throw new Error("expected accepted");
        const twice = recordObservation(once.window, once.state, o, toyStep);
        expect(twice.state).toEqual(once.state);
        expect(twice.window).toEqual(once.window);
      }),
    );
  });
});
