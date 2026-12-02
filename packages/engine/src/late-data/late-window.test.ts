import { describe, expect, it } from "vitest";

import { BIN_SECONDS } from "../baseline/slot.js";
import {
  advanceWindow,
  createLateWindow,
  isProvisional,
  recordObservation,
} from "./late-window.js";
import type { LateObservation, LateWindow } from "./late-window.js";
import { toyStart, toyStep } from "./late-window.toy.js";
import type { ToyState } from "./late-window.toy.js";

const settings = { lateWindowBins: 3 };
const at = (i: number): number => i * BIN_SECONDS;
const obs = (i: number, k: number, id = "a"): LateObservation<number> => ({
  family: "probes",
  bin: at(i),
  id,
  value: k,
});

interface Run {
  window: LateWindow<ToyState, number>;
  state: ToyState;
}

function advance(run: Run, i: number, incoming: LateObservation<number>[]): Run {
  const r = advanceWindow(run.window, run.state, at(i), incoming, toyStep, settings);
  expect(r.accepted).toBe(true);
  return { window: r.window, state: r.state };
}

const fresh = (): Run => ({ window: createLateWindow(toyStart, at(1)), state: toyStart });

describe("late window: the hand trace of the design", () => {
  it("on time gives the evidence, CUSUM and mean of the first table", () => {
    let run = fresh();
    const expected = [
      [-1.386, 0, 0.125],
      [5.627, 5.627, 0.5],
      [5.627, 11.253, 0.625],
      [5.627, 16.88, 0.6875],
    ];
    [obs(1, 0), obs(2, 3), obs(3, 3), obs(4, 3)].forEach((o, j) => {
      run = advance(run, j + 1, [o]);
      const [e, c, m] = expected[j] as number[];
      expect(run.state.evidence).toBeCloseTo(e as number, 3);
      expect(run.state.cusum).toBeCloseTo(c as number, 3);
      expect(run.state.mean).toBeCloseTo(m as number, 4);
    });
  });

  it("bin 2 delivered after bin 3 changes bin 3 and ends in the on-time state", () => {
    let run = fresh();
    run = advance(run, 1, [obs(1, 0)]);
    run = advance(run, 2, []);
    run = advance(run, 3, [obs(3, 3)]);
    expect(run.state.cusum).toBeCloseTo(5.627, 3);
    expect(run.state.mean).toBeCloseTo(0.5, 4);

    const late = recordObservation(run.window, run.state, obs(2, 3), toyStep);
    expect(late.accepted).toBe(true);
    expect(late.state.cusum).toBeCloseTo(11.253, 3);
    expect(late.state.shares).toEqual([0, 1, 1]);
    expect(late.state.mean).toBeCloseTo(0.625, 4);
    run = { window: late.window, state: late.state };
    run = advance(run, 4, [obs(4, 3)]);

    let onTime = fresh();
    [obs(1, 0), obs(2, 3), obs(3, 3), obs(4, 3)].forEach((o, j) => {
      onTime = advance(onTime, j + 1, [o]);
    });
    expect(run.state.cusum).toBeCloseTo(16.88, 3);
    expect(run.state).toEqual(onTime.state);
    expect(run.window).toEqual(onTime.window);
  });
});

describe("late window: limits and flags", () => {
  const filled = (): Run => {
    let run = fresh();
    for (let i = 1; i <= 5; i++) run = advance(run, i, [obs(i, 1)]);
    return run; // bins 3 to 5 stay in the window of three
  };

  it("rejects a bin before the window start, with a reason, and changes nothing", () => {
    const run = filled();
    const r = recordObservation(run.window, run.state, obs(2, 3), toyStep);
    expect(r.accepted).toBe(false);
    if (!r.accepted) {
      expect(r.rejection.reason).toBe("too_late");
      expect(r.rejection.message).toContain("before the start of the late window");
    }
    expect(r.state).toBe(run.state);
    expect(r.window).toBe(run.window);
  });

  it("rejects a bin that has not been scored yet", () => {
    const run = filled();
    const r = recordObservation(run.window, run.state, obs(6, 1), toyStep);
    expect(r.accepted).toBe(false);
    if (!r.accepted) expect(r.rejection.reason).toBe("not_yet_scored");
  });

  it("marks bins provisional inside the window and final outside it", () => {
    const { window } = filled();
    expect(window.windowStart).toBe(at(3));
    expect([1, 2].map((i) => isProvisional(window, at(i)))).toEqual([false, false]);
    expect([3, 4, 5].map((i) => isProvisional(window, at(i)))).toEqual([true, true, true]);
  });

  it("drops the observations of bins that left the window", () => {
    const keys = Object.values(filled().window.observations).map((o) => o.bin);
    expect(keys.sort((a, b) => a - b)).toEqual([at(3), at(4), at(5)]);
  });

  it("a duplicate replaces itself and leaves the state as it was", () => {
    const run = filled();
    const r = recordObservation(run.window, run.state, obs(4, 1), toyStep);
    expect(r.accepted).toBe(true);
    expect(r.state).toEqual(run.state);
    expect(r.window).toEqual(run.window);
  });
});
