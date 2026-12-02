import { describe, expect, it } from "vitest";

import type { HeartbeatReport } from "./types/witness.js";
import {
  ATLAS,
  BIN0,
  GRID,
  IODA,
  ZONE,
  deviceObs,
  historyState,
  levelObs,
  run,
  settings,
} from "./zone-update.testkit.js";
import type { ZoneEngineState } from "./zone-update.js";
import { updateZone } from "./zone-update.js";

const T = 300;
const normal = (bin: number, k = 1) => [
  deviceObs(ATLAS.family, bin, 100, k),
  levelObs(IODA.family, "ping", bin, 5000),
  levelObs(GRID.family, "Load", bin, 1000),
];

function walk(count: number, make: (bin: number, i: number) => ReturnType<typeof normal>) {
  let state: ZoneEngineState | null = historyState();
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const r = run(state, BIN0 + i * T, make(BIN0 + i * T, i));
    state = r.state;
    out.push(r);
  }
  return out;
}

describe("the state is plain data", () => {
  it("round-trips through JSON and continues exactly as the original does", () => {
    const rows = walk(6, (bin, i) => normal(bin, i < 4 ? 1 : 60));
    const state = rows[5]?.state as ZoneEngineState;
    const parsed = JSON.parse(JSON.stringify(state)) as ZoneEngineState;
    expect(parsed).toEqual(state);
    const next = normal(BIN0 + 6 * T, 60);
    const a = run(state, BIN0 + 6 * T, next);
    const b = run(parsed, BIN0 + 6 * T, next);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(a.result.episode.open).toBe(true);
  });
});

describe("late data", () => {
  it("an observation delivered late gives the state of the same observation on time", () => {
    const onTime = walk(4, (bin, i) => normal(bin, i === 2 ? 60 : 1));
    const late = walk(4, (bin, i) => {
      if (i === 2) return normal(bin).slice(1);
      return i === 3
        ? [...normal(bin), deviceObs(ATLAS.family, BIN0 + 2 * T, 100, 60)]
        : normal(bin);
    });
    expect(late[3]?.state).toEqual(onTime[3]?.state);
    expect(late[3]?.result).toEqual(onTime[3]?.result);
    expect(onTime[2]?.result.episode.openedAt).toBe(BIN0 + 2 * T);
  });

  it("refuses an observation older than the late window and carries on with the rest", () => {
    const rows = walk(14, (bin) => normal(bin));
    const state = rows[13]?.state as ZoneEngineState;
    const bin = BIN0 + 14 * T;
    const r = run(state, bin, [...normal(bin), deviceObs(ATLAS.family, BIN0, 100, 60)]);
    expect(r.rejected).toEqual([{ code: "too_late", family: ATLAS.family, bin: BIN0 }]);
    expect(r.result.bin).toBe(bin);
    expect(r.result.level).toBe("none");
  });
});

describe("heartbeat Families", () => {
  const SENSORS = {
    family: "citizen-sensors",
    block: "citizen-sensors",
    detects: true,
    feedsAttribution: false,
    sourceIds: ["sensor-community"],
    maxAgeSeconds: 900,
    creditLine: "Credit sensors",
    type: "heartbeat" as const,
  };
  const reports = (until: number): HeartbeatReport[] => {
    const out: HeartbeatReport[] = [];
    for (let t = BIN0; t < until; t += 150) {
      for (let d = 0; d < 6; d += 1) {
        out.push({
          family: SENSORS.family,
          zone: ZONE,
          deviceId: `s${d}`,
          source: "sensor-community",
          t,
        });
      }
    }
    return out;
  };
  const step = (prior: ZoneEngineState | null, bin: number, rs: HeartbeatReport[]) => {
    const r = updateZone({
      zone: ZONE,
      descriptors: [SENSORS],
      observations: [],
      reports: rs,
      settings,
      counts: {
        routesIntactGivenPower: 0,
        routesNotIntactGivenPower: 0,
        routesIntactGivenInternet: null,
        routesNotIntactGivenInternet: null,
        countedFrom: [],
      },
      bin,
      retrievedAt: 1,
      prior,
    });
    if (!r.ok) throw new Error(JSON.stringify(r.error));
    return r.value;
  };

  it("keeps a ring of gaps per device and counts devices that missed their rhythm", () => {
    let state: ZoneEngineState | null = null;
    const all = reports(BIN0 + 10 * T);
    for (let i = 0; i < 10; i += 1) {
      const bin = BIN0 + i * T;
      state = step(
        state,
        bin,
        all.filter((r) => r.t >= bin && r.t < bin + T),
      ).state;
    }
    const rings = state?.core.families[SENSORS.family]?.gapRings ?? {};
    expect(Object.keys(rings)).toHaveLength(6);
    expect(rings["s0"]?.gaps.every((g) => g === 150)).toBe(true);
    expect(rings["s0"]?.gaps.length).toBe(8);
    const silent = step(state, BIN0 + 10 * T + 3 * T, []);
    expect(silent.result.witnesses.used).toEqual([SENSORS.family]);
    expect(silent.result.baselines[SENSORS.family]).toEqual({ kind: "same_day", weeks: 0 });
    expect(silent.result.level).toBe("watch");
    expect(silent.result.kind).toBeNull();
    expect(silent.result.familyDarkShares[SENSORS.family]?.mean.value).toBeCloseTo(6.5 / 7, 12);
  });
});
