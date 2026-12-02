import { describe, expect, it } from "vitest";
import type { ZoneResult } from "../types/zone-result.js";
import { hindsightCurve } from "./hindsight.js";
import { atlasBin, binAt, hindsightOf, liveRun, unlabelled } from "./hindsight.testkit.js";
import {
  COUNTS,
  RETRIEVED,
  WITNESSES,
  ZONE,
  historyState,
  settings,
} from "../zone-update.testkit.js";

const COUNT = 16; // more than the late window (12 bins), so a bin 2 delivery is too late
const silent = [0, 0, 80, 70, 60, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const all = silent.map((k, i) => atlasBin(i, k));
const lateBin = 2;
const onTime = all.map((o, i) => (i === lateBin ? [] : [o]));
const late = [all[lateBin] as (typeof all)[number]];

describe("hindsight re-run (Requirements 23, 24)", () => {
  const live = liveRun(onTime, late);
  const liveAgain = liveRun(onTime, late);
  const curve = hindsightOf(COUNT - 1, all);

  it("the late bin was refused live, so the live curve never saw it", () => {
    expect(live.rejected).toBe(1);
  });

  it("gives a different hindsight curve and leaves the real-time curve unchanged", () => {
    const before = JSON.stringify(live.results);
    expect(curve).toHaveLength(COUNT);
    expect(JSON.stringify(curve.map(unlabelled))).not.toBe(before);
    // bin 2 itself now carries the 80 silent devices, bins before it are identical
    const at = (rs: readonly ZoneResult[], i: number): string =>
      JSON.stringify(unlabelled(rs[i] as ZoneResult));
    expect(at(curve, 1)).toBe(at(live.results, 1));
    expect(at(curve, lateBin)).not.toBe(at(live.results, lateBin));
    // computing hindsight never changes what was published
    expect(JSON.stringify(liveAgain.results)).toBe(before);
    expect(JSON.stringify(live.results)).toBe(before);
  });

  it("labels every hindsight point and no live point", () => {
    expect(curve.every((r) => r.hindsight)).toBe(true);
    expect(live.results.every((r) => !r.hindsight)).toBe(true);
  });

  it("refuses an observation older than the snapshot", () => {
    const r = hindsightCurve({
      zone: ZONE,
      descriptors: WITNESSES,
      settings,
      counts: COUNTS,
      snapshot: historyState(),
      lastBin: binAt(2),
      observations: [{ ...atlasBin(0, 0), bin: binAt(-1) }],
      retrievedAt: RETRIEVED,
    });
    expect(r.ok).toBe(false);
  });
});
