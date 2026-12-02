/** Hand-built examples for the probe, observatory and routing statistics and the rounding rule. */
import { describe, expect, it } from "vitest";

import { observatoryStatistic } from "./observatory.js";
import { probeStatistic, probeWindowStarts, type DownEvent } from "./probe.js";
import { round3 } from "./round.js";
import { routingStatistic, type RoutingPoint } from "./routing.js";

const ONSET = 1_745_836_380; // 2025-04-28T10:33:00Z
const A = ONSET - 5 * 3600;
const down = (deviceId: string, t: number, asn: string | null = null): DownEvent => ({
  deviceId,
  t,
  asn,
});

describe("round3", () => {
  it("rounds an exact tie to the even thousandth, as the reference does", () => {
    expect(round3(5 / 16)).toBe(0.312); // 0.3125
    expect(round3(3 / 16)).toBe(0.188); // 0.1875
    expect(round3(1 / 16)).toBe(0.062); // 0.0625
    expect(round3(7 / 16)).toBe(0.438); // 0.4375
  });
  it("rounds other values to the nearest thousandth", () => {
    expect(round3(1 / 3)).toBe(0.333);
    expect(round3(4 / 247)).toBe(0.016);
    expect(round3(0.5)).toBe(0.5);
  });
});

describe("probeStatistic", () => {
  it("has 93 windows from onset - 5 h, the last one ending at onset + 3 h", () => {
    const starts = probeWindowStarts(ONSET);
    expect(starts).toHaveLength(93);
    expect(starts[0]).toBe(A);
    expect(starts[92]).toBe(ONSET + 3 * 3600 - 1200);
  });

  it("counts a device once per window and a null operator not at all", () => {
    const events = [
      down("p1", A + 4000, "X"),
      down("p1", A + 4100, "X"),
      down("p2", A + 4200, null),
    ];
    const r = probeStatistic(events, 10, ONSET);
    expect(r.peakDisconnected20min).toBe(2);
    expect(r.operatorsInPeak).toBe(1);
    expect(r.peakShare).toBe(0.2);
  });

  it("gives the later window when two windows have the same largest count", () => {
    // One event at A + 3000 sits in windows 6..10, one at A + 9000 in windows 26..30: all count 1.
    const r = probeStatistic([down("a", A + 3000), down("b", A + 9000)], 100, ONSET);
    expect(r.peakDisconnected20min).toBe(1);
    expect(r.peakWindowStartUtc).toBe(A + 9000); // the last window that holds the second event
  });

  it("has no peak share when there are no connected probes, and the last window when all are zero", () => {
    const r = probeStatistic([], 0, ONSET);
    expect(r.peakShare).toBeNull();
    expect(r.peakDisconnected20min).toBe(0);
    expect(r.peakWindowStartUtc).toBe(ONSET + 3 * 3600 - 1200);
  });

  it("takes the baseline median over windows 0, 4, 8, ... and the mean of two central values", () => {
    // An event at A + 1200 j sits in windows 4j-3..4j, so it adds 1 to window 4j: 12 of the 24.
    const events = Array.from({ length: 12 }, (_, j) => down(`d${j}`, A + 1200 * j));
    expect(probeStatistic(events, 50, ONSET).baselineMedian20min).toBe(0.5);
  });

  it("ignores events outside the 8-hour window", () => {
    const r = probeStatistic([down("a", A - 1), down("b", ONSET + 3 * 3600)], 5, ONSET);
    expect(r.peakDisconnected20min).toBe(0);
  });
});

describe("observatoryStatistic", () => {
  const onset = 36_000; // index(onset - 5 h) = 30, index(onset - 30 min) = 57, index(onset + 3 h) = 78
  const series = (values: (number | null)[], over: object = {}) => ({
    datasource: "bgp", from: 0, step: 600, values, ...over,
  }); // prettier-ignore
  const flat = (pre: number, post: number): (number | null)[] => [
    ...Array<number>(57).fill(pre),
    ...Array<number>(43).fill(post),
  ];

  it("is min(post) over median(pre), to three decimals", () => {
    const values = flat(100, 100);
    values[60] = 40;
    expect(observatoryStatistic([series(values)], onset)).toEqual([
      { datasource: "bgp", ratio: 0.4 },
    ]);
  });

  it("drops nulls and takes the mean of two central values for an even count", () => {
    const values = flat(0, 75).map((v, i) => (i >= 30 && i < 57 ? null : v));
    values[30] = 100;
    values[31] = 200;
    expect(observatoryStatistic([series(values)], onset)[0]?.ratio).toBe(0.5); // 75 / 150
  });

  it("is null, not zero, for a zero median, an empty side, or a bad step", () => {
    expect(observatoryStatistic([series(flat(0, 5))], onset)[0]?.ratio).toBeNull();
    expect(observatoryStatistic([series(flat(1, 1).slice(0, 57))], onset)[0]?.ratio).toBeNull();
    expect(observatoryStatistic([series(Array(100).fill(null))], onset)[0]?.ratio).toBeNull();
    expect(observatoryStatistic([series(flat(1, 1), { step: 0 })], onset)[0]?.ratio).toBeNull();
  });

  it("keeps a real ratio of zero", () => {
    expect(observatoryStatistic([series(flat(100, 0))], onset)[0]?.ratio).toBe(0);
  });

  it("clamps an index before the first value to zero", () => {
    const r = observatoryStatistic([series(flat(10, 5), { from: 25_000 })], onset);
    expect(r[0]?.ratio).toBe(1);
  });
});

describe("routingStatistic", () => {
  const pt = (t: number, v: number | null): RoutingPoint => ({ t, v });

  it("is min(post) over median(pre) with the half-open bounds of the method", () => {
    const pre = [pt(ONSET - 18000, 100), pt(ONSET - 3600, 200), pt(ONSET - 1801, 300)]; // median 200
    const post = [pt(ONSET - 1800, 150), pt(ONSET, 180), pt(ONSET + 10800, 1)]; // last is outside
    expect(routingStatistic([...pre, ...post], [], ONSET)).toEqual({
      v4Prefixes: 0.75,
      originNetworks: null,
    });
  });

  it("drops null and -1 points, and is null for an empty side or a zero median", () => {
    const points = [pt(ONSET - 3600, 100), pt(ONSET - 3000, -1), pt(ONSET - 100, null)];
    expect(routingStatistic(points, points, ONSET).v4Prefixes).toBeNull();
    expect(routingStatistic([pt(ONSET - 3600, 0), pt(ONSET, 5)], [], ONSET).v4Prefixes).toBeNull();
  });
});
