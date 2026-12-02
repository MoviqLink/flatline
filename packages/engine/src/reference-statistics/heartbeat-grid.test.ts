/** Example tests for the heartbeat, grid and frequency statistics (Requirements 8, 9, 34). */
import { describe, expect, it } from "vitest";

import { flattenEnergyCharts, flattenHeartbeat, flattenRedElectrica } from "./flatten.js";
import { frequencyStatistic, gridStatistic } from "./grid.js";
import { heartbeatStatistic } from "./heartbeat.js";

const ONSET = 1_745_836_380;
const PRE = ONSET - 3600; // inside `pre`
const POST = ONSET + 600; // inside `post`

describe("heartbeatStatistic", () => {
  it("counts devices that report before and after, and takes the offset of the silent ones", () => {
    const reports = [
      { deviceId: "a", t: ONSET - 100 },
      { deviceId: "a", t: ONSET + 2000 }, // a is still alive after
      { deviceId: "b", t: ONSET - 300 },
      { deviceId: "b", t: ONSET - 100 }, // b's last report before onset + 30 min
      { deviceId: "c", t: ONSET - 1000 }, // c's last report
      { deviceId: "d", t: ONSET + 100 }, // d did not report before the onset hour
    ];
    expect(heartbeatStatistic(reports, 5, ONSET)).toEqual({
      devices: 5,
      reportingBefore: 3,
      reportingAfter: 1,
      silentShare: 0.667,
      medianLastReportOffsetSeconds: -550, // median of -100 and -1000, an even count
    });
  });

  it("gives a null silentShare and a null offset when nobody reported before", () => {
    const r = heartbeatStatistic([{ deviceId: "a", t: ONSET + 2000 }], 4, ONSET);
    expect(r).toEqual({
      devices: 4,
      reportingBefore: 0,
      reportingAfter: 0,
      silentShare: null,
      medianLastReportOffsetSeconds: null,
    });
  });

  it("gives silentShare 0 and a null offset when every device is still alive", () => {
    const reports = [
      { deviceId: "a", t: ONSET - 10 },
      { deviceId: "a", t: ONSET + 1800 },
    ];
    const r = heartbeatStatistic(reports, 1, ONSET);
    expect(r.silentShare).toBe(0);
    expect(r.medianLastReportOffsetSeconds).toBeNull();
  });
});

describe("gridStatistic", () => {
  const base = [
    { t: PRE, v: 100 },
    { t: PRE + 60, v: 200 },
  ];

  it("counts a null in post as missing and never reads it as zero", () => {
    const r = gridStatistic([...base, { t: POST, v: null }, { t: POST + 300, v: 50 }], ONSET);
    expect(r.missingAfter).toBe(1);
    expect(r.minAfter).toBe(50);
    expect(r.medianBefore).toBe(150); // even count: mean of the two central values
    expect(r.minOverNormal).toBe(0.333);
  });

  it("gives null figures when post holds only nulls, and counts them all", () => {
    const r = gridStatistic([...base, { t: POST, v: null }, { t: POST + 60, v: null }], ONSET);
    expect(r).toEqual({ medianBefore: 150, minAfter: null, minOverNormal: null, missingAfter: 2 });
  });

  it("gives a null ratio when the median before is zero", () => {
    const r = gridStatistic(
      [
        { t: PRE, v: 0 },
        { t: POST, v: 5 },
      ],
      ONSET,
    );
    expect(r.minOverNormal).toBeNull();
    expect(r.minAfter).toBe(5);
  });

  it("splits at onset minus 30 minutes: the boundary belongs to post", () => {
    const r = gridStatistic(
      [
        { t: PRE, v: 10 },
        { t: ONSET - 1800, v: 4 },
      ],
      ONSET,
    );
    expect(r.medianBefore).toBe(10);
    expect(r.minAfter).toBe(4);
  });
});

describe("frequencyStatistic", () => {
  it("takes the first second of the minimum and the median of all published values", () => {
    const points = [
      { t: ONSET + 50, v: 49.9 },
      { t: ONSET + 40, v: 49.8 },
      { t: ONSET + 30, v: null },
      { t: ONSET + 60, v: 49.8 },
      { t: ONSET + 20, v: 50.0 },
    ];
    const r = frequencyStatistic(points, ONSET);
    expect(r).toMatchObject({ minHz: 49.8, minAtUtc: ONSET + 40, secondsFromOnset: 40 });
    expect(r?.medianHz).toBeCloseTo(49.85, 10);
  });

  it("returns null for a series with no published value", () => {
    expect(frequencyStatistic([{ t: ONSET, v: null }], ONSET)).toBeNull();
  });
});

describe("Red Eléctrica figures pass through unchanged", () => {
  it("keeps the published megawatt values, with no rescaling", () => {
    const r = gridStatistic(
      [
        { t: PRE, v: 27576 },
        { t: POST, v: 1769 },
      ],
      ONSET,
    );
    expect(r.medianBefore).toBe(27576);
    expect(r.minAfter).toBe(1769);
    const flat = flattenRedElectrica("ES", r);
    expect(flat.find((f) => f.name === "ES.redElectrica.realDemand.minAfter")?.value).toBe(1769);
  });
});

describe("flatten", () => {
  it("names figures as the lab does and marks the integer leaves as counts", () => {
    const hb = heartbeatStatistic([], 2, ONSET);
    const flat = flattenHeartbeat("wspr", new Map([["PT", hb]]));
    expect(flat).toContainEqual({ name: "PT.wspr.devices", kind: "count", value: 2 });
    expect(flat).toContainEqual({ name: "PT.wspr.silentShare", kind: "number", value: null });

    const g = gridStatistic([], ONSET);
    const ec = flattenEnergyCharts("ES", new Map([["Fossil gas", g]]), null);
    const names = ec.map((f) => f.name);
    expect(names).toContain("ES.energyCharts.series.Fossil gas.missingAfter");
    expect(names).toContain("ES.energyCharts.frequency.minAtUtc");
    expect(ec.find((f) => f.name.endsWith("missingAfter"))?.kind).toBe("count");
    expect(ec.find((f) => f.name.endsWith("minAtUtc"))?.kind).toBe("number");
  });
});
