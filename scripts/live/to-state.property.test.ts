import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ReplayBundle } from "@flatline/catalog-types";
import type { BuildInput, ZoneInput } from "../build-catalog/types.ts";
import { descriptorFor } from "../validate/detector-descriptors.ts";
import { committedSettings } from "../validate/detector-inputs.ts";
import type { SourceResult } from "./http.ts";
import { gridOf } from "./to-state-grid.ts";
import { devicesOf } from "./to-state-devices.ts";

const settings = committedSettings();
const START = 1_796_271_000;
const BINS = 96;
const grid = descriptorFor("grid", ["energy-charts"]);
const probes = descriptorFor("ripe-atlas-probes", ["ripe-atlas"]);
if (grid === null || probes === null) throw new Error("no descriptor");

const empty: never[][] = Array.from({ length: BINS }, () => []);

// Feature: live-reading, Property 7: the grid part is one of two explicit shapes
// **Validates: Requirements 5.3**
describe("grid part", () => {
  const value = fc.option(
    fc.oneof(fc.double({ min: 100, max: 90_000, noNaN: true }), fc.constant(0)),
    { nil: null },
  );
  const args = (results: SourceResult[] = []) => ({
    input: { start: START, settings },
    now: START + 99999,
    results,
  });
  const median = (xs: number[]): number => {
    const v = [...xs].sort((x, y) => x - y);
    const m = Math.floor(v.length / 2);
    return v.length % 2 === 1 ? (v[m] as number) : ((v[m - 1] as number) + (v[m] as number)) / 2;
  };
  const feed = (signal: string, values: (number | null)[]): ZoneInput => ({
    zone: "ES",
    descriptors: [grid],
    observations: values.map((v, i) => [
      { kind: "level", family: "grid", signal, zone: "ES", bin: START + i * 300, value: v },
    ]),
    reports: empty,
  });

  it("holds the engine reference at the latest demand, or null, and never turns a gap into zero", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("Load", "real"),
        fc.array(value, { minLength: BINS, maxLength: BINS }),
        (signal, values) => {
          const g = gridOf(feed(signal, values), args(), null);
          const last = values.reduce<number>((k, v, i) => (v !== null ? i : k), -1);
          if (last < 0) return expect(g.operatorFeed).toBe(false);
          if (g.operatorFeed === false) throw new Error("no feed");
          const t = START + last * 300;
          expect(g.series).toHaveLength(BINS);
          g.series.forEach((p, i) => expect(p.value).toBe(values[i]));
          expect(g.demand.sourceId).toEqual(signal === "real" ? ["ree"] : ["energy-charts"]);
          expect(g.demand.observedAt).toBe(t);
          const inside = values.filter(
            (v, i): v is number =>
              v !== null && START + i * 300 >= t - 5 * 3600 && START + i * 300 < t - 1800,
          );
          const m = inside.length >= settings.sameDayMinBins ? median(inside) : null;
          if (m === null || m === 0) {
            expect([g.reference, g.ratio, g.baseline]).toEqual([null, null, null]);
            return;
          }
          expect(g.reference?.value).toBe(m);
          expect(g.reference?.observedAt).toBe(g.demand.observedAt);
          expect(g.ratio?.value).toBeCloseTo(g.demand.value / m, 9);
        },
      ),
      { numRuns: 150 },
    );
  });

  it("is the no-feed marker for a zone without an operator feed, with the reason when given", () => {
    const z: ZoneInput = { zone: "BD", descriptors: [], observations: empty, reports: empty };
    expect(gridOf(z, args(), null)).toMatchObject({ operatorFeed: false });
    const reason = "energy-charts has no data for this zone (HTTP 400).";
    const absent = {
      id: "energy-charts",
      answered: true,
      files: {},
      note: null,
      absent: { BD: reason },
    };
    expect(gridOf(z, args([absent]), null)).toEqual({
      operatorFeed: false,
      note: reason,
    });
  });
});

// Feature: live-reading, Property 8: device counts aggregate consistently
// **Validates: Requirements 5.4**
describe("device counts", () => {
  const zoneArb = fc.array(
    fc.tuple(fc.integer({ min: 0, max: 60 }), fc.double({ min: 0, max: 1, noNaN: true })),
    {
      minLength: BINS,
      maxLength: BINS,
    },
  );
  it("the worldwide figures are the sums of the zones, and shares are reported over expected", () => {
    fc.assert(
      fc.property(fc.array(zoneArb, { minLength: 1, maxLength: 6 }), (zs) => {
        const zones: ZoneInput[] = zs.map((bins, zi) => ({
          zone: `Z${String(zi)}`,
          descriptors: [probes],
          observations: bins.map(([n, f], i) => [
            {
              kind: "device",
              family: "ripe-atlas-probes",
              zone: `Z${String(zi)}`,
              bin: START + i * 300,
              n,
              silentDeviceIds: Array.from({ length: Math.floor(n * f) }, (_, j) => `d${String(j)}`),
            },
          ]),
          reports: empty,
        }));
        const input = { zones } as unknown as BuildInput;
        const fam = devicesOf(
          input,
          { familyCounts: {} } as unknown as ReplayBundle,
          START + 95 * 300,
          7,
        )["ripe-atlas-probes"];
        expect(fam).toBeDefined();
        const by = Object.values(fam?.byZone ?? {});
        expect(by).toHaveLength(zs.length);
        expect(fam?.worldwide?.reported.value).toBe(by.reduce((s, c) => s + c.reported.value, 0));
        expect(fam?.worldwide?.expected.value).toBe(by.reduce((s, c) => s + c.expected.value, 0));
        for (const c of by) expect(c.reported.value).toBeLessThanOrEqual(c.expected.value);
        for (const [zone, row] of Object.entries(fam?.shareByZone ?? {})) {
          const bins = zs[Number(zone.slice(1))] as [number, number][];
          row.forEach((share, i) => {
            const [n, f] = bins[i] as [number, number];
            expect(share).toBe(n === 0 ? null : (n - Math.floor(n * f)) / n);
          });
        }
      }),
      { numRuns: 100 },
    );
  });
});
