import { describe, expect, it } from "vitest";
import type { DeviceEvent, LevelWitness } from "@flatline/adapters";
import {
  isBinLayout,
  layoutBins,
  pickLevelSignal,
  reduceDevice,
  reduceHeartbeat,
  reduceLevel,
  windowStartFor,
  BIN_SECONDS,
} from "./bin.ts";

const ONSET = 1_000_000;
const START = windowStartFor(ONSET);

function layout(firstBin?: number, binCount?: number) {
  const result = layoutBins(START, firstBin, binCount);
  if (!isBinLayout(result)) throw new Error("unexpected error layout");
  return result;
}

describe("layoutBins", () => {
  it("opens five hours before the onset and shifts by whole weeks", () => {
    expect(START).toBe(ONSET - 5 * 3600);
    expect(windowStartFor(ONSET, 7 * 86_400)).toBe(START - 7 * 86_400);
  });

  it("defaults to the full 96 Bins and clamps a slice past the end", () => {
    expect(layout().count).toBe(96);
    expect(layout(90, 20)).toMatchObject({ firstBin: 90, count: 6 });
    expect(layout(10)).toMatchObject({ firstBin: 10, count: 86 });
  });

  it("rejects more than 96 Bins by name", () => {
    const result = layoutBins(START, 0, 97);
    expect(isBinLayout(result)).toBe(false);
    expect(JSON.stringify(result)).toContain("limit is 96, 97 requested");
  });
});

describe("reduceDevice", () => {
  const populations = [{ zone: "ES", count: 10, devices: [] }];
  const down = (t: number, id: string): DeviceEvent => ({
    t,
    deviceId: id,
    zone: "ES",
    network: null,
    kind: "down",
  });
  const up = (t: number, id: string): DeviceEvent => ({ ...down(t, id), kind: "up" });

  it("counts a probe that disconnects several times once, and ends it on reconnect", () => {
    const t0 = START + 10 * BIN_SECONDS;
    const events = [
      down(t0 + 1, "1"),
      down(t0 + 20, "1"),
      down(t0 + 30, "2"),
      up(t0 + BIN_SECONDS + 5, "1"),
    ];
    const bins = reduceDevice(populations, events, "ES", layout());
    expect(bins[9]?.silent).toBe(0);
    expect(bins[10]).toMatchObject({ expected: 10, silent: 2, reporting: 8 });
    // Probe 1 reconnected inside bin 11: it still counts there, then stops.
    expect(bins[11]?.silent).toBe(2);
    expect(bins[12]?.silent).toBe(1);
  });

  it("ignores other zones and slices Bins", () => {
    const other: DeviceEvent = { ...down(START + 1, "9"), zone: "FR" };
    const bins = reduceDevice(populations, [other], "ES", layout(5, 3));
    expect(bins).toHaveLength(3);
    expect(bins.every((b) => b.silent === 0)).toBe(true);
    expect(bins[0]?.startUtc).toBe(START + 5 * BIN_SECONDS);
  });
});

describe("reduceHeartbeat", () => {
  it("expects a device from its first report and counts it once per Bin", () => {
    const devices = [
      { deviceId: "a", zone: "ES-MD", network: null, lat: null, lon: null, isAnchor: false },
      { deviceId: "b", zone: "ES", network: null, lat: null, lon: null, isAnchor: false },
      { deviceId: "c", zone: "FR", network: null, lat: null, lon: null, isAnchor: false },
    ];
    const reports = [
      { t: START + 1, deviceId: "a" },
      { t: START + 2, deviceId: "a" },
      { t: START + 3, deviceId: "b" },
      { t: START + 4, deviceId: "c" },
      { t: START + BIN_SECONDS + 1, deviceId: "a" },
    ];
    const bins = reduceHeartbeat(devices, reports, "ES", layout(0, 3));
    expect(bins[0]).toMatchObject({ expected: 2, reporting: 2, silent: 0 });
    expect(bins[1]).toMatchObject({ expected: 2, reporting: 1, silent: 1 });
    expect(bins[2]).toMatchObject({ expected: 2, reporting: 0, silent: 2 });
  });
});

describe("reduceLevel", () => {
  const witness: LevelWitness = {
    kind: "level",
    series: [
      {
        kind: "regular",
        zone: "ES",
        signal: "bgp",
        from: START,
        step: 900,
        values: [4, null, 8],
      },
    ],
  };

  it("leaves unpublished Bins null, never zero", () => {
    const bins = reduceLevel(witness, "bgp", layout(0, 12));
    expect(bins[0]?.value).toBe(4);
    expect(bins[1]?.value).toBeNull();
    expect(bins[2]?.value).toBeNull();
    // The null point at 900 s leaves its Bin empty; the next published point is in Bin 6.
    expect(bins[3]?.value).toBeNull();
    expect(bins[6]?.value).toBe(8);
    expect(bins.filter((b) => b.value === 0)).toHaveLength(0);
  });

  it("returns all-null Bins for an unknown signal and picks a series by preference", () => {
    expect(reduceLevel(witness, "nope", layout(0, 4)).every((b) => b.value === null)).toBe(true);
    expect(pickLevelSignal(witness, ["x", "bgp"])).toBe("bgp");
    expect(pickLevelSignal(witness, ["x"])).toBe("bgp");
  });
});
