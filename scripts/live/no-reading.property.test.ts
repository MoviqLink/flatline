import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { StateFile } from "@flatline/catalog-types";
import { ran } from "./run-testkit.ts";
import { DROP_FAMILY, MIN_AREA_DEVICES, SHORT_BINS, dropsOf } from "./to-state-drops.ts";

const ZONES = ["DE", "ES", "PT"];

// Feature: live-reading, Property 4: missing witnesses never produce a normal reading
// **Validates: Requirements 3.2, 3.4, 3.5**
describe("a source that fails", () => {
  it("leaves the zones that depended only on it with no reading, never normal", async () => {
    await fc.assert(
      fc.asyncProperty(fc.subarray(ZONES), async (blind) => {
        const r = await ran({
          zones: ZONES,
          noProbes: blind,
          dark: { ES: { share: 0.8, fromBin: 80 } },
        });
        for (const z of ZONES) {
          const level = r.state.zones[z]?.level;
          if (blind.includes(z)) expect(level).toBe("no_reading");
          else expect(level).not.toBe("no_reading");
        }
        expect(r.state.reading.zonesNoReading).toBe(blind.length);
        // The files are still all written.
        expect(r.files.has("lite/index.html")).toBe(true);
        for (const z of blind) expect(r.files.get(`api/v1/line/${z}.txt`)).toContain("NOWIT");
      }),
      { numRuns: 12 },
    );
  });

  it("names the missing witness and keeps only the time it was last seen", async () => {
    const previous = (await ran({ zones: ZONES })).state;
    const seen = previous.sources["ripe-atlas"]?.lastObservationAt;
    expect(seen).toBeTypeOf("number");
    const r = await ran(
      { zones: ZONES, down: ["atlas.ripe.net"] },
      { previous: previous as StateFile },
    );
    expect(r.state.reading.zonesNoReading).toBe(ZONES.length);
    expect(r.state.sources["ripe-atlas"]).toMatchObject({
      answered: false,
      lastObservationAt: seen,
    });
    expect(r.state.sources["ripe-atlas"]?.note).toContain("Last seen");
    for (const z of ZONES) {
      expect(r.state.zones[z]?.missingWitnesses).toContain("ripe-atlas");
      expect(r.state.zones[z]?.level).toBe("no_reading");
      expect(r.state.zones[z]?.probability).toBeNull();
    }
    expect(r.state.devices["ripe-atlas-probes"]).toBeUndefined();
  });
});

describe("drops of the probes", () => {
  const START = 1_796_271_000;
  const N = 24;
  const bins = Array.from({ length: N }, (_, i) => START + i * 300);
  type Silent = readonly (readonly string[] | null)[];
  /** A zone of ten probes; per bin the silent ones, or null for a bin with no observation. */
  const zone = (silent: Silent) =>
    ({
      zone: "ES",
      observations: silent.map((ids) =>
        ids === null ? [] : [{ kind: "device", family: DROP_FAMILY, n: 10, silentDeviceIds: ids }],
      ),
    }) as unknown as Parameters<typeof dropsOf>[0];
  /** Per bin, the probes whose span of silence [from, until) holds it. */
  const spans = (...of: (readonly [string, number, number])[]): string[][] =>
    bins.map((_, i) => of.filter(([, from, until]) => i >= from && i < until).map(([id]) => id));
  const at = (lat: number, lon: number, ...ids: string[]) =>
    ids.map((id) => ({ family: DROP_FAMILY, zone: "ES", id, lat, lon }));

  it("counts a probe that goes silent after reporting, and which drops were short", () => {
    // p1 is back after two bins, p2 after thirteen, p3 was silent all along, p4 is still silent.
    const silent = spans(["p1", 3, 5], ["p2", 3, 16], ["p3", 0, N], ["p4", 20, N]);
    const d = dropsOf(zone(silent), [], bins, START + N * 300);
    expect(d?.drops).toMatchObject({ value: 3, unit: "count", certainty: "measured" });
    expect(d?.drops.sourceId).toEqual(["ripe-atlas"]);
    expect(d?.short.value).toBe(1);
    expect(d?.perHour).toEqual([2, 1]);
    expect(d?.peak).toEqual({ bin: bins[3], count: 2 });
    expect(d?.connected).toMatchObject({ value: 0.8208, unit: "share" });
    expect(SHORT_BINS * 300).toBe(1800);
  });

  it("infers nothing across a bin without observation, and is null with no observation at all", () => {
    const gap: Silent = [[], null, ["p1"], ["p1"], []];
    const d = dropsOf(zone(gap), [], bins.slice(0, 5), START);
    expect([d?.drops.value, d?.short.value, d?.peak]).toEqual([0, 0, null]);
    expect(dropsOf(zone([null, null]), [], bins.slice(0, 2), START)).toBeNull();
    expect(dropsOf(zone([[], []]), [], bins.slice(0, 2), START)?.connected.value).toBe(1);
  });

  it("lists an area by its centre, only with enough probes, the most drops first", () => {
    const silent = spans(["a1", 2, 4], ["a2", 6, 8], ["a2", 10, 12], ["b1", 2, 4], ["c1", 5, 6]);
    const devices = [
      ...at(40.4, -3.7, "a1", "a2", "a3", "a4", "a5"),
      ...at(41.4, 2.2, "b1", "b2", "b3", "b4", "b5", "b6"),
      ...at(37.4, -5.9, "c1", "c2"),
      ...at(43.3, -8.4, "d1", "d2", "d3", "d4", "d5"),
      { family: DROP_FAMILY, zone: "PT", id: "a1", lat: 38.7, lon: -9.1 },
    ];
    const areas = dropsOf(zone(silent), devices, bins, START)?.areas ?? [];
    // Two probes are not enough to list their area; an area without a drop is not listed.
    expect(areas.map((a) => a.drops)).toEqual([3, 1]);
    expect(Object.keys(areas[0] ?? {}).sort()).toEqual(["drops", "lat", "lon"]);
    expect(MIN_AREA_DEVICES).toBe(5);
    for (const a of areas)
      expect(devices.some((d) => d.lat === a.lat && d.lon === a.lon)).toBe(false);
  });

  it("holds its sums for any silence", () => {
    const ids = fc.uniqueArray(fc.constantFrom("p1", "p2", "p3", "p4", "p5"), { maxLength: 5 });
    const silence = fc.array(fc.option(ids, { nil: null }), { minLength: 1, maxLength: N });
    fc.assert(
      fc.property(silence, (silent) => {
        const d = dropsOf(zone(silent), [], bins.slice(0, silent.length), START);
        if (d === null) return void expect(silent.every((x) => x === null)).toBe(true);
        expect(d.perHour.reduce((s, v) => s + v, 0)).toBe(d.drops.value);
        expect(d.short.value).toBeLessThanOrEqual(d.drops.value);
        expect(d.peak?.count ?? 0).toBeLessThanOrEqual(d.drops.value);
        expect(d.peak === null).toBe(d.drops.value === 0);
        expect(d.connected.value).toBeGreaterThanOrEqual(0);
        expect(d.connected.value).toBeLessThanOrEqual(1);
      }),
    );
  });
});
