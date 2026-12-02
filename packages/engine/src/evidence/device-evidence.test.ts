/**
 * Piece 3a hand examples (design "3a. Device Witnesses") and the known artefacts of device
 * Families: repeated down events, a high normal silence rate, the radio top-of-hour dip.
 */
import { describe, expect, it } from "vitest";

import { hourOfWeekBaseline } from "../baseline/baseline.js";
import { slotOf } from "../baseline/slot.js";
import { loadSettings } from "../settings/settings.js";
import type { SlotWeek } from "../types/slot.js";
import {
  baselineSilenceRate,
  batteryCounts,
  countSilentDevices,
  deviceEvidence,
  gatedDeviceEvidence,
  sourceStatus,
  type SourceState,
} from "./device-evidence.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

describe("deviceEvidence hand examples", () => {
  it("0 silent of 10 at p0 = 0.3 is -ln 11", () => {
    expect(deviceEvidence(10, 0, 0.3)).toBeCloseTo(-Math.log(11), 9);
    expect(deviceEvidence(10, 0, 0.3)).toBeCloseTo(-2.398, 3);
  });
  it("4 silent of 10 at p0 = 0.1 is 2.200", () => {
    expect(deviceEvidence(10, 4, 0.1)).toBeCloseTo(2.2, 3);
  });
  it("0 of 7 is -ln 8 for p0 = 0.01, 0.5 and 0.9", () => {
    for (const p0 of [0.01, 0.5, 0.9]) expect(deviceEvidence(7, 0, p0)).toBeCloseTo(-2.079, 3);
    expect(deviceEvidence(7, 0, 0.9)).toBeCloseTo(-Math.log(8), 9);
  });
  it("3 of 3 at p0 = 0.1 is 5.627", () => {
    expect(deviceEvidence(3, 3, 0.1)).toBeCloseTo(5.627, 3);
  });
  it("k = 0 to 10 of 10 at p0 = 0.1 gives the table", () => {
    const table = [-2.398, -1.705, -0.745, 0.547, 2.2, 4.217, 6.597, 9.354, 12.532, 16.234, 20.733];
    table.forEach((e, k) => expect(deviceEvidence(10, k, 0.1)).toBeCloseTo(e, 3));
  });
  it("a bigger population with the same share gives weaker evidence (no cap)", () => {
    expect(deviceEvidence(100, 11, 0.1)).toBeCloseTo(-2.758, 3);
    expect(deviceEvidence(200, 22, 0.1)).toBeCloseTo(-3.007, 3);
  });
  it("gives zero for n = 0 and NaN outside the domain", () => {
    expect(deviceEvidence(0, 0, 0.2)).toBe(0);
    expect(deviceEvidence(5, 6, 0.2)).toBeNaN();
    expect(deviceEvidence(5, 1, 0)).toBeNaN();
    expect(deviceEvidence(5, 1, 1)).toBeNaN();
  });
});

describe("baselineSilenceRate", () => {
  it("pools Bins: 54 Bins of 196 probes with 27 silent give 27.5 / 10,585", () => {
    const bins = Array.from({ length: 54 }, (_, i) => ({ n: 196, k: i < 27 ? 1 : 0 }));
    expect(baselineSilenceRate(bins)).toBeCloseTo(27.5 / 10585, 12);
  });
  it("is never 0, even with no silence", () => {
    expect(baselineSilenceRate([{ n: 196, k: 0 }])).toBeGreaterThan(0);
  });
});

describe("staleness and unreachable sources (Requirement 12.2, 12.3)", () => {
  const fresh: SourceState = {
    newestObservationAt: 1000,
    evaluatedAt: 1300,
    maxAgeSeconds: 600,
    unreachable: false,
  };
  it("classifies fresh, stale and unreachable apart", () => {
    expect(sourceStatus(fresh)).toBe("fresh");
    expect(sourceStatus({ ...fresh, evaluatedAt: 1601 })).toBe("stale");
    expect(sourceStatus({ ...fresh, newestObservationAt: null })).toBe("stale");
    expect(sourceStatus({ ...fresh, unreachable: true })).toBe("unreachable");
  });
  it("a stale or unreachable source adds zero and counts no silent device", () => {
    const live = gatedDeviceEvidence(fresh, 10, 8, 0.1);
    expect(live.evidence).toBeGreaterThan(0);
    const stale = gatedDeviceEvidence({ ...fresh, evaluatedAt: 5000 }, 10, 8, 0.1);
    expect(stale).toEqual({ status: "stale", evidence: 0, n: 0, k: 0 });
    const down = gatedDeviceEvidence({ ...fresh, unreachable: true }, 10, 8, 0.1);
    expect(down).toEqual({ status: "unreachable", evidence: 0, n: 0, k: 0 });
  });
});

describe("browser battery reports", () => {
  it("an unreadable report counts as nothing; only charging to battery is silent", () => {
    const r = (deviceId: string, readable: boolean, wasCharging: boolean, charging: boolean) => ({
      deviceId,
      readable,
      wasCharging,
      charging,
    });
    const counts = batteryCounts([
      r("a", true, true, false),
      r("b", true, true, true),
      r("c", false, true, false),
      r("d", true, false, false),
    ]);
    expect(counts).toEqual({ n: 2, k: 1 });
    expect(batteryCounts([r("c", false, true, false)])).toEqual({ n: 0, k: 0 });
  });
});

describe("known artefacts", () => {
  it("a probe that disconnects several times in a window counts once", () => {
    expect(countSilentDevices(["p1", "p1", "p1", "p2"])).toBe(2);
    expect(countSilentDevices([])).toBe(0);
  });
  it("citizen sensors with a high normal silence rate need more silence for the same evidence", () => {
    const flaky = baselineSilenceRate([{ n: 100, k: 20 }]);
    const steady = baselineSilenceRate([{ n: 100, k: 1 }]);
    expect(deviceEvidence(40, 10, flaky)).toBeLessThan(deviceEvidence(40, 10, steady));
  });
  it("radio: the :03 dip is compared with the :03 slot, not with the hour", () => {
    // Monday 2025-04-28: 10:03 and 10:08 UTC. Lab data: WSPR is silent at xx:03 every hour.
    const dip = 1745834580;
    const next = dip + 300;
    const weeks = (silent: number): SlotWeek[] =>
      Array.from({ length: 8 }, () => ({ c: 9, h: null, silent, devicesSum: null }));
    const at = (silent: number) => hourOfWeekBaseline(weeks(silent), settings)?.p0 as number;
    const slot = settings.baselineSlot.radio;
    expect(slotOf(dip, slot)).not.toBe(slotOf(next, slot));
    const p0Dip = at(9);
    const p0Normal = at(1);
    expect(p0Dip).toBeGreaterThan(0.9);
    expect(p0Normal).toBeLessThan(0.2);
    // 9 of 9 silent at the usual dip is almost no evidence; 9 of 9 at the next Bin is a lot.
    expect(Math.abs(deviceEvidence(9, 9, p0Dip))).toBeLessThan(0.5);
    expect(deviceEvidence(9, 9, p0Normal)).toBeGreaterThan(5);
  });
});
