import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ReplayBundle } from "@flatline/catalog-types";
import type { BuildInput, ZoneInput } from "../build-catalog/types.ts";
import { descriptorFor } from "../validate/detector-descriptors.ts";
import { gridOf } from "./to-state-grid.ts";
import { devicesOf } from "./to-state-devices.ts";

const START = 1_796_271_000;
const BINS = 96;
const grid = descriptorFor("grid", ["energy-charts"]);
const probes = descriptorFor("ripe-atlas-probes", ["ripe-atlas"]);
if (grid === null || probes === null) throw new Error("no descriptor");

const empty: never[][] = Array.from({ length: BINS }, () => []);

// Feature: live-reading, Property 7: the grid part is one of two explicit shapes
// **Validates: Requirements 5.3**
describe("grid part", () => {
  const value = fc.option(fc.double({ min: 100, max: 90_000, noNaN: true }), { nil: null });
  it("is a full entry or the explicit no-feed marker, and never turns a gap into zero", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.constantFrom("Load", "real"),
        fc.array(value, { minLength: BINS, maxLength: BINS }),
        (withFeed, signal, values) => {
          const z: ZoneInput = {
            zone: "ES",
            descriptors: withFeed ? [grid] : [],
            observations: withFeed
              ? values.map((v, i) => [
                  {
                    kind: "level",
                    family: "grid",
                    signal,
                    zone: "ES",
                    bin: START + i * 300,
                    value: v,
                  },
                ])
              : empty,
            reports: empty,
          };
          const g = gridOf(z, START, 300, START + 99999, null);
          if (g.operatorFeed === false) {
            expect(g.note.length).toBeGreaterThan(0);
            return;
          }
          expect(withFeed).toBe(true);
          expect(g.series).toHaveLength(BINS);
          g.series.forEach((p, i) => expect(p.value).toBe(values[i]));
          expect(g.demand.unit).toBe("megawatts");
          expect(g.demand.certainty).toBe("official");
          expect(g.demand.sourceId).toEqual(["energy-charts"]);
          expect(g.ratio.value).toBeCloseTo(g.demand.value / g.reference.value, 9);
          expect(g.series.filter((p) => p.value !== null).at(-1)?.value).toBe(g.demand.value);
        },
      ),
      { numRuns: 150 },
    );
  });

  it("is the no-feed marker for a zone without an operator feed", () => {
    const z: ZoneInput = { zone: "BD", descriptors: [], observations: empty, reports: empty };
    expect(gridOf(z, START, 300, 0, null)).toMatchObject({ operatorFeed: false });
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
