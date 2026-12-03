// The two optional RunOptions of the replay catalogue (`onBin`, `bins`) leave the run unchanged.
import { describe, expect, it } from "vitest";
import type { Observation } from "@flatline/engine";
import { BIN_SECONDS, WINDOW_BINS } from "./detector-bins.ts";
import { descriptorsFor } from "./detector-descriptors.ts";
import { committedSettings } from "./detector-inputs.ts";
import { runZoneWindow } from "./detector-run.ts";
import type { RunConfig } from "./detector-run.ts";
import type { ZoneWindowInput } from "./detector-window.ts";

const START = 1_745_800_200;
const ids = Array.from({ length: 40 }, (_, i) => `p${String(i)}`);

function input(): ZoneWindowInput {
  const observations: Observation[][] = Array.from({ length: WINDOW_BINS }, (_, i) => [
    {
      kind: "device",
      family: "ripe-atlas-probes",
      zone: "ES",
      bin: START + i * BIN_SECONDS,
      n: 40,
      silentDeviceIds: i >= 60 ? ids.slice(0, 30) : [],
    },
  ]);
  return {
    zone: "ES",
    start: START,
    sources: ["ripe-atlas"],
    descriptors: descriptorsFor(["ripe-atlas"]),
    observations,
    reports: observations.map(() => []),
    gridWitness: false,
    probes: 40,
  };
}

const config: RunConfig = {
  settings: committedSettings(),
  counts: {
    routesIntactGivenPower: 0,
    routesNotIntactGivenPower: 0,
    routesIntactGivenInternet: null,
    routesNotIntactGivenInternet: null,
    countedFrom: [],
  },
  ablate: [],
};

describe("runZoneWindow options", () => {
  it("gives the same summary with no options and with bins 96 and a no-op onBin", () => {
    const plain = runZoneWindow(input(), config);
    const withOptions = runZoneWindow(input(), config, { bins: 96, onBin: () => undefined });
    expect(plain.error).toBeNull();
    expect(withOptions).toEqual(plain);
  });

  it("calls onBin once per bin and stops after `bins`", () => {
    const seen: number[] = [];
    runZoneWindow(input(), config, { onBin: (bin) => seen.push(bin) });
    expect(seen).toHaveLength(WINDOW_BINS);
    expect(seen[1]).toBe(START + BIN_SECONDS);
    const short: number[] = [];
    const s = runZoneWindow(input(), config, { bins: 12, onBin: (bin) => short.push(bin) });
    expect(short).toHaveLength(12);
    expect(s.statistic).toHaveLength(12);
  });
});
