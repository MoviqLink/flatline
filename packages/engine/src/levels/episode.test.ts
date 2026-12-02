import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import { INITIAL_EPISODE, episodeStep, isRecovering } from "./episode.js";
import type { EpisodeState, EpisodeStep } from "./episode.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;
const thr = settings.onsetThreshold;
const HIGH = thr + 1;
const LOW = thr - 1;

interface Bin {
  readonly stat: number;
  readonly p: number;
  readonly fused?: number | null;
}

/** Run the lifecycle over bins 1, 2, 3, ... and return every step. */
function run(bins: readonly Bin[], start: EpisodeState = INITIAL_EPISODE): EpisodeStep[] {
  const steps: EpisodeStep[] = [];
  let state = start;
  bins.forEach((b, i) => {
    const step = episodeStep(
      state,
      { bin: i + 1, zoneStatistic: b.stat, pOutage: b.p, fusedDarkShare: b.fused ?? null },
      settings,
    );
    steps.push(step);
    state = step.state;
  });
  return steps;
}

const transitions = (steps: readonly EpisodeStep[]): string[] => steps.map((s) => s.transition);

describe("episode: opening", () => {
  it("opens at the first bin the zone statistic reaches the threshold", () => {
    const steps = run([
      { stat: LOW, p: 0.001 },
      { stat: thr, p: 0.01 },
      { stat: HIGH, p: 0.2 },
    ]);
    expect(transitions(steps)).toEqual(["none", "opened", "none"]);
    expect(steps[1]?.state.openedAt).toBe(2);
    expect(steps[2]?.state.openedAt).toBe(2);
  });

  it("opens no second Episode on top of an open one", () => {
    const steps = run([
      { stat: HIGH, p: 0.1 },
      { stat: LOW, p: 0.1 },
      { stat: HIGH, p: 0.1 },
    ]);
    expect(transitions(steps)).toEqual(["opened", "none", "none"]);
    expect(steps[2]?.state.openedAt).toBe(1);
  });
});

describe("episode: closing by P(outage)", () => {
  it("closes at the first bin P falls below one half after having reached it", () => {
    const steps = run([
      { stat: HIGH, p: 0.2 },
      { stat: HIGH, p: 0.98 },
      { stat: HIGH, p: 0.5 },
      { stat: HIGH, p: 0.49 },
    ]);
    expect(transitions(steps)).toEqual(["opened", "none", "none", "closed"]);
    expect(steps[3]?.state.open).toBe(false);
  });

  it("does not close by quiet bins once it has reached one half", () => {
    const steps = run([
      { stat: HIGH, p: 0.9 },
      { stat: LOW, p: 0.7 },
      { stat: LOW, p: 0.7 },
      { stat: LOW, p: 0.7 },
      { stat: LOW, p: 0.7 },
      { stat: LOW, p: 0.4 },
    ]);
    expect(transitions(steps)).toEqual(["opened", "none", "none", "none", "none", "closed"]);
  });

  it("counts the opening bin as a bin since opening", () => {
    const steps = run([
      { stat: HIGH, p: 0.6 },
      { stat: HIGH, p: 0.3 },
    ]);
    expect(transitions(steps)).toEqual(["opened", "closed"]);
  });
});

describe("episode: the quiet close", () => {
  it("closes at the third consecutive bin below the threshold when P never reached one half", () => {
    expect(settings.episodeQuietBins).toBe(3);
    const steps = run([
      { stat: HIGH, p: 0.3 },
      { stat: LOW, p: 0.2 },
      { stat: LOW, p: 0.1 },
      { stat: LOW, p: 0.1 },
      { stat: LOW, p: 0.1 },
    ]);
    expect(transitions(steps)).toEqual(["opened", "none", "none", "closed", "none"]);
    expect(steps[2]?.state.quietBins).toBe(2);
  });

  it("restarts the count when the statistic is back above the threshold", () => {
    const steps = run([
      { stat: HIGH, p: 0.3 },
      { stat: LOW, p: 0.2 },
      { stat: LOW, p: 0.2 },
      { stat: HIGH, p: 0.2 },
      { stat: LOW, p: 0.2 },
      { stat: LOW, p: 0.2 },
      { stat: LOW, p: 0.2 },
    ]);
    expect(transitions(steps)).toEqual([
      "opened",
      "none",
      "none",
      "none",
      "none",
      "none",
      "closed",
    ]);
  });

  it("restarts the count when P reaches one half, and then only P closes it", () => {
    const steps = run([
      { stat: HIGH, p: 0.3 },
      { stat: LOW, p: 0.2 },
      { stat: LOW, p: 0.2 },
      { stat: LOW, p: 0.6 },
      { stat: LOW, p: 0.6 },
    ]);
    expect(transitions(steps)).toEqual(["opened", "none", "none", "none", "none"]);
    expect(steps[4]?.state.quietBins).toBe(0);
    expect(steps[4]?.state.reachedHalf).toBe(true);
  });
});

describe("episode: re-opening", () => {
  it("needs the statistic below the threshold in a bin since the close", () => {
    const steps = run([
      { stat: HIGH, p: 0.9 },
      { stat: HIGH, p: 0.1 }, // closes: the bin of the close does not count as below
      { stat: HIGH, p: 0.1 }, // still above, no new Episode on the same signal
      { stat: LOW, p: 0.1 }, // below once
      { stat: HIGH, p: 0.1 }, // may open now
    ]);
    expect(transitions(steps)).toEqual(["opened", "closed", "none", "none", "opened"]);
    expect(steps[4]?.state.openedAt).toBe(5);
  });

  it("does not count the bin of the close, even when the statistic is below the threshold", () => {
    const steps = run([
      { stat: HIGH, p: 0.3 },
      { stat: LOW, p: 0.1 },
      { stat: LOW, p: 0.1 },
      { stat: LOW, p: 0.1 }, // quiet close at bin 4
      { stat: HIGH, p: 0.1 }, // no bin below since the close yet
    ]);
    expect(transitions(steps)).toEqual(["opened", "none", "none", "closed", "none"]);
  });
});

describe("episode: the recovering label", () => {
  it("is set once the fused dark share is below half of its peak, only while open", () => {
    const steps = run([
      { stat: HIGH, p: 0.9, fused: 0.1 },
      { stat: HIGH, p: 0.9, fused: 0.16 },
      { stat: HIGH, p: 0.9, fused: 0.08 },
      { stat: HIGH, p: 0.9, fused: 0.079 },
      { stat: HIGH, p: 0.9, fused: null },
      { stat: HIGH, p: 0.9, fused: 0.2 },
    ]);
    expect(steps.map((s) => s.recovering)).toEqual([false, false, false, true, false, false]);
    expect(steps[5]?.state.peakFusedDarkShare).toBe(0.2);
  });

  it("is false with no Episode open and with no peak", () => {
    expect(isRecovering(INITIAL_EPISODE, 0)).toBe(false);
    expect(isRecovering({ ...INITIAL_EPISODE, open: true, peakFusedDarkShare: 0 }, 0)).toBe(false);
  });

  it("is false at the bin the Episode closes", () => {
    const steps = run([
      { stat: HIGH, p: 0.9, fused: 0.2 },
      { stat: HIGH, p: 0.1, fused: 0.01 },
    ]);
    expect(steps[1]?.transition).toBe("closed");
    expect(steps[1]?.recovering).toBe(false);
  });
});
