/** Property tests for the reference statistics (probe peak order invariance, earlier-week folds). */
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { settingsTable } from "./control.js";
import { earlierWeeksSummary, type EarlierWeekZone } from "./earlier-weeks.js";
import { probeStatistic, type DownEvent } from "./probe.js";

const ONSET = 1_745_836_380;
const A = ONSET - 5 * 3600;

const downEvent: fc.Arbitrary<DownEvent> = fc.record({
  deviceId: fc.integer({ min: 0, max: 30 }).map(String),
  t: fc.integer({ min: A - 600, max: ONSET + 3 * 3600 + 600 }),
  asn: fc.option(fc.integer({ min: 1, max: 6 }).map(String), { nil: null }),
});

describe("Property: the peak window of the probe statistic does not depend on record order", () => {
  /** **Validates: Requirements 4.3, 4.5** */
  it("gives the same statistic for any permutation of the down events", () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(downEvent, fc.nat()), { maxLength: 80 }),
        fc.integer({ min: 0, max: 200 }),
        (keyed, probes) => {
          const events = keyed.map(([e]) => e);
          const shuffled = [...keyed].sort((a, b) => a[1] - b[1]).map(([e]) => e);
          expect(probeStatistic(shuffled, probes, ONSET)).toEqual(
            probeStatistic(events, probes, ONSET),
          );
        },
      ),
    );
  });

  /** **Validates: Requirements 4.3, 4.5** */
  it("never counts more distinct devices than exist, and the peak is the last maximal window", () => {
    fc.assert(
      fc.property(fc.array(downEvent, { maxLength: 80 }), (events) => {
        const r = probeStatistic(events, 100, ONSET);
        const max = Math.max(...r.windows.map((w) => w.count));
        expect(r.peakDisconnected20min).toBe(max);
        expect(r.peakDisconnected20min).toBeLessThanOrEqual(
          new Set(events.map((e) => e.deviceId)).size,
        );
        const lastMax = [...r.windows].reverse().find((w) => w.count === max);
        expect(r.peakWindowStartUtc).toBe(lastMax?.startUtc);
      }),
    );
  });
});

const zoneArb: fc.Arbitrary<EarlierWeekZone> = fc
  .record({
    event: fc.constantFrom("argentina", "balcanes", "chile", "iberia", "panama"),
    week: fc.constantFrom(1 as const, 2 as const, 3 as const),
    cc: fc.constantFrom("AR", "CL", "ES", "KZ", "PH", "PT", "UY", "ZA"),
    affectedInEvent: fc.boolean(),
    probesConnected: fc.integer({ min: 10, max: 300 }),
    peak: fc.nat({ max: 300 }),
    operatorsInPeak: fc.integer({ min: 0, max: 8 }),
    windowStartUtc: fc.integer({ min: 1_600_000_000, max: 1_700_000_000 }),
  })
  .map(({ peak, ...z }) => ({
    ...z,
    peakDisconnected20min: Math.min(peak, z.probesConnected),
    peakShare: Math.round((Math.min(peak, z.probesConnected) / z.probesConnected) * 1000) / 1000,
    peakWindowStartUtc: z.windowStartUtc + 300 * (peak % 93),
  }));

/** One zone per (event, week, country), as the fold is defined over a set of zones. */
const zonesArb = fc.uniqueArray(zoneArb, {
  maxLength: 60,
  selector: (z) => `${z.event}/${z.week}/${z.cc}`,
});

describe("Property: earlier-week figures add up and are ordered as the reference orders them", () => {
  /** **Validates: Requirements 38.3, 38.5** */
  it("counts zones as the sum over events and weeks, and zone-hours as 8 per zone", () => {
    fc.assert(
      fc.property(zonesArb, (zones) => {
        const s = earlierWeeksSummary(zones);
        expect(s.windows).toBe(zones.length);
        expect(s.zoneHours).toBe(zones.length * 8);
        expect(s.weeks.reduce((n, w) => n + w.zones, 0)).toBe(s.windows);
        expect(s.weeks.reduce((n, w) => n + w.zoneHours, 0)).toBe(s.zoneHours);
        for (const row of s.settings) {
          expect(row.ofWhichInAffectedCountries).toBeLessThanOrEqual(row.falseAlarms);
          expect(row.falseAlarms).toBeLessThanOrEqual(s.windows);
        }
        // Stricter rows never count more: the table is monotone in minShare for a fixed pair.
        for (let i = 0; i + 2 < s.settings.length; i++) {
          expect((s.settings[i + 2] as { falseAlarms: number }).falseAlarms).toBeLessThanOrEqual(
            (s.settings[i] as { falseAlarms: number }).falseAlarms,
          );
        }
      }),
    );
  });

  /** **Validates: Requirements 38.5, 38.7** */
  it("is the same for any order of the zones, and agrees with the settings table", () => {
    fc.assert(
      fc.property(zonesArb, (zones) => {
        const s = earlierWeeksSummary(zones);
        expect(earlierWeeksSummary([...zones].reverse())).toEqual(s);
        const table = settingsTable([], zones);
        expect(s.settings.map((r) => r.falseAlarms)).toEqual(table.map((r) => r.falseAlarms));
      }),
    );
  });

  /** **Validates: Requirements 38.7** */
  it("lists at most 25 highest peaks by exact share descending, then event, week and country", () => {
    fc.assert(
      fc.property(zonesArb, (zones) => {
        const peaks = earlierWeeksSummary(zones).highestPeaks;
        expect(peaks.length).toBe(Math.min(25, zones.length));
        for (let i = 1; i < peaks.length; i++) {
          const p = peaks[i - 1] as EarlierWeekZone;
          const q = peaks[i] as EarlierWeekZone;
          const sp = p.peakDisconnected20min / p.probesConnected;
          const sq = q.peakDisconnected20min / q.probesConnected;
          const key = (z: EarlierWeekZone): string => `${z.event}/${z.week}/${z.cc}`;
          expect(sp > sq || (sp === sq && key(p) < key(q))).toBe(true);
        }
      }),
    );
  });
});
