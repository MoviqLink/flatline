/** Hand-built examples for the control statistic, the settings table and the earlier weeks. */
import { describe, expect, it } from "vitest";

import { controlStatistic, meetsRow, settingsTable, SETTINGS_ROW_KEYS } from "./control.js";
import type { SettingsRowKey } from "./control.js";
import {
  earlierWeeksSummary,
  earlierWeekZones,
  type EarlierWeekZone,
  type EarlierWeekZoneInput,
} from "./earlier-weeks.js";
import type { DownEvent } from "./probe.js";

describe("controlStatistic", () => {
  it("reads x[floor(n/2)], x[floor(0.9 n)], x[floor(0.99 n)] and x[n-1] of the sorted list", () => {
    const x = [0.5, 0.1, 0.3, 0.2, 0.9, 0.7, 0.4, 0.6, 0.8, 0.0]; // sorted: 0.0 .. 0.9
    expect(controlStatistic(x)).toEqual({ p50: 0.5, p90: 0.9, p99: 0.9, max: 0.9 });
  });
  it("reads p99 at index 99 of 100 values", () => {
    const x = Array.from({ length: 100 }, (_, i) => i / 1000);
    expect(controlStatistic(x)).toEqual({ p50: 0.05, p90: 0.09, p99: 0.099, max: 0.099 });
  });
  it("has no quantiles, not zeros, for an empty list", () => {
    expect(controlStatistic([])).toBeNull();
  });
});

describe("settingsTable", () => {
  const z = (cc: string, count: number, probes: number, operators: number) => ({
    cc,
    peakShare: probes > 0 ? Math.round((count / probes) * 1000) / 1000 : null,
    peakDisconnected20min: count,
    operatorsInPeak: operators,
    probesConnected: probes,
  });

  it("has the eight rows in order: minShare 0.05, 0.10, 0.20, 0.30, each with (3,2) then (5,3)", () => {
    expect(SETTINGS_ROW_KEYS.map((r) => [r.minShare, r.minProbes, r.minOperators])).toEqual([
      [0.05, 3, 2], [0.05, 5, 3], [0.1, 3, 2], [0.1, 5, 3],
      [0.2, 3, 2], [0.2, 5, 3], [0.3, 3, 2], [0.3, 5, 3],
    ]); // prettier-ignore
  });

  it("lists detected affected zones sorted by country code and counts control false alarms", () => {
    const affected = [z("PT", 29, 100, 4), z("ES", 142, 196, 34), z("CU", 0, 0, 0)];
    const controls = [z("AA", 4, 20, 2), z("BB", 6, 100, 3), z("CC", 1, 4, 1)];
    const rows = settingsTable(affected, controls);
    expect(rows[0]?.detected).toEqual(["ES", "PT"]);
    expect(rows[6]?.detected).toEqual(["ES"]); // PT is 0.29, below 0.3
    expect(rows.map((r) => r.falseAlarms)).toEqual([2, 1, 1, 0, 1, 0, 0, 0]);
  });

  it("reads minShare on the share before rounding when the probes are given", () => {
    const zone = z("XX", 5, 101, 2); // 5/101 = 0.0495, printed 0.05
    expect(zone.peakShare).toBe(0.05);
    const row = SETTINGS_ROW_KEYS[0] as SettingsRowKey;
    expect(meetsRow(zone, row)).toBe(false);
    const { cc, peakShare, peakDisconnected20min, operatorsInPeak } = zone;
    expect(meetsRow({ cc, peakShare, peakDisconnected20min, operatorsInPeak }, row)).toBe(true);
  });

  it("never lets a zone without a peak share meet a row", () => {
    expect(settingsTable([z("CU", 0, 0, 0)], [z("CU", 0, 0, 0)])[0]).toMatchObject({
      detected: [],
      falseAlarms: 0,
    });
  });
});

const ONSET = 1_745_836_380; // Iberia, 2025-04-28T10:33:00Z

/** `n` distinct devices, `ops` distinct operators, all with a down event just after `start`. */
function burst(n: number, ops: number, start: number): DownEvent[] {
  return Array.from({ length: n }, (_, i) => ({
    deviceId: `p${i}`,
    t: start + (i % 100),
    asn: `AS${i % ops}`,
  }));
}
const input = (cc: string, probes: number, downEvents: DownEvent[], affected = false): EarlierWeekZoneInput => ({
  cc, probesConnected: probes, downEvents, affectedInEvent: affected,
}); // prettier-ignore

describe("earlierWeekZones: the four hand-checked zones of the design", () => {
  const week = (k: number): number => ONSET - k * 604800;
  const cases: [string, number, string, number, number, number, number, number[]][] = [
    // event, week, cc, probes, peak, operators, burst start, rows met (indices)
    ["iberia", 1, "ES", 247, 4, 2, week(1) - 18000 + 14700 + 30, []],
    ["chequia", 2, "PH", 105, 53, 2, week(2) - 18000 + 9000 + 30, [0, 2, 4, 6]],
    ["bangladesh", 2, "TJ", 10, 5, 1, week(2) - 18000 + 6000 + 30, []],
    ["argentina", 3, "KZ", 58, 28, 3, week(3) - 18000 + 12000 + 30, [0, 1, 2, 3, 4, 5, 6, 7]],
  ];
  it.each(cases)("%s week %i %s", (event, k, cc, probes, peak, ops, start, rows) => {
    const [zone] = earlierWeekZones(event, k as 1 | 2 | 3, ONSET, [
      input(cc, probes, burst(peak, ops, start)),
    ]);
    expect(zone).toMatchObject({
      event, week: k, cc, probesConnected: probes, peakDisconnected20min: peak, operatorsInPeak: ops,
      peakShare: Math.round((peak / probes) * 1000) / 1000,
      windowStartUtc: week(k) - 18000,
    }); // prettier-ignore
    const met = SETTINGS_ROW_KEYS.map((r, i) =>
      meetsRow(zone as EarlierWeekZone, r) ? i : -1,
    ).filter((i) => i >= 0);
    expect(met).toEqual(rows);
  });

  it("reads the printed shares 0.016, 0.505, 0.5 and 0.483", () => {
    const shares = cases.map(
      ([e, k, cc, p, n, o, s]) =>
        earlierWeekZones(e, k as 1 | 2 | 3, ONSET, [input(cc, p, burst(n, o, s))])[0]?.peakShare,
    );
    expect(shares).toEqual([0.016, 0.505, 0.5, 0.483]);
  });

  it("puts the peak of the Iberia zone at 09:38:00Z, window 49 of 93", () => {
    const [zone] = earlierWeekZones("iberia", 1, ONSET, [
      input("ES", 247, burst(4, 2, week(1) - 18000 + 14700 + 30)),
    ]);
    expect(zone?.peakWindowStartUtc).toBe(week(1) - 18000 + 14700);
    expect(new Date((zone?.peakWindowStartUtc ?? 0) * 1000).toISOString()).toBe(
      "2025-04-21T09:38:00.000Z",
    );
  });
});

describe("earlierWeekZones and earlierWeeksSummary", () => {
  const zone = (event: string, week: 1 | 2 | 3, cc: string, probes: number, count: number, ops: number, affected = false) =>
    earlierWeekZones(event, week, ONSET, [input(cc, probes, burst(count, ops, ONSET - week * 604800 - 9000), affected)])[0] as EarlierWeekZone; // prettier-ignore

  it("drops a country with 9 Connected probes, keeps one with 10, and orders by country code", () => {
    const zones = earlierWeekZones("iberia", 1, ONSET, [
      input("ZZ", 10, []), input("AA", 9, []), input("MM", 50, []),
    ]); // prettier-ignore
    expect(zones.map((z) => z.cc)).toEqual(["MM", "ZZ"]);
  });

  it("summarises the four hand-checked zones", () => {
    const zones = [
      zone("iberia", 1, "ES", 247, 4, 2, true),
      zone("chequia", 2, "PH", 105, 53, 2),
      zone("bangladesh", 2, "TJ", 10, 5, 1),
      zone("argentina", 3, "KZ", 58, 28, 3),
    ];
    const s = earlierWeeksSummary(zones);
    expect(s.windows).toBe(4);
    expect(s.zoneHours).toBe(32);
    expect(s.peakShareQuantiles).toEqual({ p50: 0.5, p90: 0.505, p99: 0.505, max: 0.505 });
    expect(s.settings.map((r) => r.falseAlarms)).toEqual([2, 1, 2, 1, 2, 1, 2, 1]);
    expect(s.settings.every((r) => r.ofWhichInAffectedCountries === 0)).toBe(true); // ES meets no row
    expect(s.highestPeaks.map((z) => z.cc)).toEqual(["PH", "TJ", "KZ", "ES"]);
    expect(s.affectedCountriesInEarlierWeeks.map((z) => z.cc)).toEqual(["ES"]);
    expect(s.weeks.map((w) => [w.event, w.week, w.zones, w.zoneHours])).toEqual([
      ["argentina", 3, 1, 8], ["bangladesh", 2, 1, 8], ["chequia", 2, 1, 8], ["iberia", 1, 1, 8],
    ]); // prettier-ignore
    expect(s.weeks[3]?.windowEndUtc).toBe((s.weeks[3]?.windowStartUtc ?? 0) + 28800);
  });

  it("counts, among the zones that meet a row, those that are affected countries", () => {
    const zones = [
      zone("argentina", 1, "AR", 35, 13, 9, true),
      zone("argentina", 1, "UY", 20, 8, 3),
    ];
    const s = earlierWeeksSummary(zones);
    expect(s.settings.map((r) => [r.falseAlarms, r.ofWhichInAffectedCountries])).toEqual([
      [2, 1], [2, 1], [2, 1], [2, 1], [2, 1], [2, 1], [2, 1], [2, 1],
    ]); // prettier-ignore
  });

  it("orders ties of the printed share by the share before rounding, then event, week, country", () => {
    const high = zone("zeta", 1, "AA", 16, 5, 2); // 0.3125 prints 0.312
    const low = zone("alpha", 1, "BB", 253, 79, 2); // 0.31225 prints 0.312
    expect([high.peakShare, low.peakShare]).toEqual([0.312, 0.312]);
    expect(earlierWeeksSummary([low, high]).highestPeaks.map((z) => z.cc)).toEqual(["AA", "BB"]);
    const a = zone("alpha", 1, "CC", 16, 5, 2);
    const b = zone("alpha", 2, "AA", 16, 5, 2);
    expect(earlierWeeksSummary([high, b, a]).highestPeaks.map((z) => [z.event, z.week, z.cc])).toEqual([
      ["alpha", 1, "CC"], ["alpha", 2, "AA"], ["zeta", 1, "AA"],
    ]); // prettier-ignore
  });

  it("keeps at most 25 highest peaks and lists affected countries in the order given", () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      zone("e", 1, `C${String(i).padStart(2, "0")}`, 100, i + 3, 2),
    );
    expect(earlierWeeksSummary(many).highestPeaks).toHaveLength(25);
    const zones = [zone("b", 1, "XX", 20, 1, 1, true), zone("a", 1, "YY", 20, 1, 1, true)];
    expect(
      earlierWeeksSummary(zones, ["b", "a"]).affectedCountriesInEarlierWeeks.map((z) => z.event),
    ).toEqual(["b", "a"]);
    expect(earlierWeeksSummary(zones).affectedCountriesInEarlierWeeks.map((z) => z.event)).toEqual([
      "a",
      "b",
    ]);
  });
});
