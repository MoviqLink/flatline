/**
 * Piece 3b hand example (design "3b. Heartbeat Witnesses"): the floor of 120 s is a test literal
 * passed through the settings, not the committed measurement.
 */
import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import type { DetectorSettings } from "../types/settings.js";
import { baselineSilenceRate, deviceEvidence } from "./device-evidence.js";
import {
  countHeartbeat,
  evaluationTime,
  hasKnownRhythm,
  isSilent,
  pushReport,
  usualInterval,
  type DeviceRhythm,
  type HeartbeatDevice,
} from "./heartbeat-silence.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const committed = loaded.value;
const settings: DetectorSettings = { ...committed, cadenceFloor: { test: 120, fast: 30 } };

const last = 100_000;
const device = (gaps: number[], sinceLast: number): { d: HeartbeatDevice; tEval: number } => ({
  d: { state: { last, gaps }, source: "test" },
  tEval: last + sinceLast,
});

describe("usual interval and silence rule", () => {
  it("uses the median gap, never below the floor", () => {
    expect(usualInterval([150, 140, 146, 152, 149], 120)).toBe(149);
    expect(usualInterval([60, 62, 58, 61], 120)).toBe(120);
  });
  it("the margin of the committed settings is 3 and the ring holds 8 gaps", () => {
    expect(committed.silenceMargin).toBe(3);
    expect(committed.knownRhythmMinGaps).toBe(4);
    expect(committed.gapRingSize).toBe(8);
  });
  it("is silent only when strictly beyond margin × usual", () => {
    const g = [120, 120, 120, 120];
    expect(isSilent({ last, gaps: g }, last + 360, 120, settings)).toBe(false);
    expect(isSilent({ last, gaps: g }, last + 361, 120, settings)).toBe(true);
  });
});

describe("hand table of the design", () => {
  const rows = [
    device([150, 140, 146, 152, 149], 460), // A: limit 447, silent
    device([60, 62, 58, 61], 300), // B: usual 120 (floor), limit 360, alive
    device([600, 610, 590], 9000), // C: 3 gaps, not counted
    device([118, 121, 120, 119, 122, 120], 365), // D: limit 360, silent
  ];
  // The rows share one tEval in the design; align each device's last report to it.
  const tEval = last + 1_000_000;
  const devices = rows.map((r) => ({
    ...r.d,
    state: { ...r.d.state, last: tEval - (r.tEval - last) },
  }));

  it("gives n = 3 and k = 2 and excludes the device with 3 gaps", () => {
    const c = countHeartbeat(devices, tEval, settings);
    expect(c).toMatchObject({ n: 3, k: 2, excluded: 1, unknownSource: 0 });
  });
  it("removing device C changes nothing", () => {
    const without = devices.filter((_, i) => i !== 2);
    expect(countHeartbeat(without, tEval, settings)).toMatchObject({ n: 3, k: 2 });
  });
  it("gives evidence 1.912 with p0 = 30.5 / 241", () => {
    const p0 = baselineSilenceRate([
      ...Array.from({ length: 12 }, (_, i) => ({ n: 20, k: i < 6 ? 3 : 2 })),
    ]);
    expect(p0).toBeCloseTo(30.5 / 241, 12);
    expect(deviceEvidence(3, 2, p0)).toBeCloseTo(1.912, 3);
  });
});

describe("Gap_Ring and report handling", () => {
  it("keeps the last gapRingSize gaps", () => {
    let s: DeviceRhythm | undefined;
    for (let i = 0; i < 12; i++) s = pushReport(s, 1000 + i * 100 + i, settings);
    expect(s?.gaps).toHaveLength(8);
    expect(s?.gaps.every((g) => g === 101)).toBe(true);
  });
  it("a report at the same second, or an older one, adds no gap", () => {
    const s = pushReport(pushReport(undefined, 1000, settings), 1100, settings);
    expect(pushReport(s, 1100, settings)).toBe(s);
    expect(pushReport(s, 900, settings)).toBe(s);
  });
  it("needs four gaps before the rhythm is known", () => {
    expect(hasKnownRhythm({ last, gaps: [1, 2, 3] }, settings)).toBe(false);
    expect(hasKnownRhythm({ last, gaps: [1, 2, 3, 4] }, settings)).toBe(true);
    expect(isSilent({ last, gaps: [1, 2, 3] }, last + 99_999, 0, settings)).toBeNull();
  });
  it("evaluates at the end of the Bin", () => {
    expect(evaluationTime(1_745_836_200)).toBe(1_745_836_500);
  });
});

describe("known artefacts and unknown sources", () => {
  it("a citizen sensor is judged against its own rhythm", () => {
    // Same 1500 s of silence: a 600 s sensor is alive (limit 1800), a 60 s sensor is silent.
    const slow = { state: { last, gaps: [600, 600, 600, 600] }, source: "fast" };
    const quick = { state: { last, gaps: [60, 60, 60, 60] }, source: "fast" };
    const tEval = last + 1500;
    expect(countHeartbeat([slow], tEval, settings)).toMatchObject({ n: 1, k: 0 });
    expect(countHeartbeat([quick], tEval, settings)).toMatchObject({ n: 1, k: 1 });
  });
  it("a source with no measured Cadence_Floor is left out, never given a default", () => {
    const d = { state: { last, gaps: [60, 60, 60, 60] }, source: "mystery" };
    expect(countHeartbeat([d], last + 99_999, settings)).toMatchObject({
      n: 0,
      k: 0,
      unknownSource: 1,
    });
  });
});
