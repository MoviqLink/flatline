import { fetchMetar } from "./supplementary-device-sources.ts";
import { scheduledPowerZones } from "./energy-charts-coverage.ts";
import { previousElectricity } from "./previous-electricity.ts";
import { liveWindow } from "./fetch-window.ts";
import { fetchEnergyCharts } from "./sources-grid.ts";
import { fakeDeps, NOW } from "./testkit.ts";
import { electricityOf } from "./to-state-electricity.ts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAX_ZONES, readWatchList } from "./watch-list.ts";

const code = fc.stringMatching(/^[A-Z]{2}$/);

// Feature: live-reading, Property 2: the watch list size gate
// **Validates: Requirements 1.4, 1.5**
describe("watch list", () => {
  it("is used as is up to 30 zones and refused above, naming the limit", () => {
    fc.assert(
      fc.property(fc.uniqueArray(code, { minLength: 0, maxLength: 60 }), (zones) => {
        const r = readWatchList(zones);
        if (zones.length <= MAX_ZONES) {
          expect(r).toEqual({ ok: true, value: [...zones].sort() });
        } else {
          expect(r.ok).toBe(false);
          if (!r.ok) expect(r.error).toContain("30");
        }
      }),
      { numRuns: 150 },
    );
  });

  it("refuses anything that is not a list of country codes", () => {
    expect(readWatchList("ES").ok).toBe(false);
    expect(readWatchList(["es"]).ok).toBe(false);
    expect(readWatchList([1]).ok).toBe(false);
  });

  it("the committed list is valid and holds the zones chosen for their coverage", async () => {
    const raw: unknown = JSON.parse(
      (await import("node:fs")).readFileSync(new URL("./zones.json", import.meta.url), "utf8"),
    );
    const r = readWatchList(raw);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual(expect.arrayContaining(["ES", "PT", "DE", "FR", "US"]));
  });
});

it("collects v2 national data outside frequency coverage without treating gaps as zero", async () => {
  const w = liveWindow(NOW);
  const t = w.end - 9 * 3600;
  const sampled = (at: number, values: object) => ({
    timestamp: new Date(at * 1000).toISOString(),
    values,
  });
  const deps = fakeDeps({ zones: ["LV"] });
  const answer = await fetchEnergyCharts(
    {
      ...deps,
      fetch: (url) => {
        expect(String(url)).toContain("/v2/public_power?country=lv");
        return Promise.resolve(
          new Response(
            JSON.stringify({
              endpoint: "public_power",
              country: "lv",
              interval_minutes: 60,
              unit: "MW",
              series: [
                { id: "load", name: "Load" },
                { id: "wind", name: "Wind" },
                { id: "trade", name: "Cross border electricity trading" },
              ],
              data: [sampled(t, { load: 100, wind: 40 }), sampled(t + 3600, { trade: -10 })],
            }),
          ),
        );
      },
    },
    ["LV"],
    w,
    ["LV"],
  );
  const d = electricityOf("LV", [answer], NOW, false);
  expect(d?.demand).toMatchObject({ value: 100, observedAt: t });
  expect(d?.exchange).toMatchObject({ value: -10, observedAt: t + 3600 });
  expect(d?.energy).toMatchObject({ used: { value: 100 }, covered: { value: 3600 } });
  expect(d?.frequency).toBeUndefined();
});

it("alternates the supplemental feeds without excluding a country from either cycle forever", () => {
  const supplemental = ["BG", "CY", "EE", "FI", "IE", "LT", "LV", "NO", "SE"];
  const watch = ["ES", ...supplemental];
  const a = scheduledPowerZones(watch, 0);
  const b = scheduledPowerZones(watch, 900);
  expect(a.filter((z) => b.includes(z))).toEqual(["ES"]);
  expect(new Set([...a, ...b])).toEqual(new Set(watch));
  expect(Math.max(a.length, b.length)).toBe(6);
});

it("retains the original demand as display context when a reading skips a country", () => {
  const demand = {
    value: 500,
    unit: "megawatts" as const,
    sourceId: ["energy-charts"],
    observedAt: NOW - 1800,
    retrievedAt: NOW - 900,
    certainty: "official" as const,
  };
  const entry = {
    operatorFeed: true as const,
    family: "grid",
    demand,
    reference: null,
    baseline: null,
    ratio: null,
    series: [],
  };
  expect(previousElectricity(entry, NOW, false).details?.demand).toBe(demand);
  expect(previousElectricity(entry, NOW, true).details?.demand).toBeUndefined();
  expect(previousElectricity(entry, NOW + 49 * 3600, false).details?.demand).toBeUndefined();
});

it("counts the reference airport once and only exposes public station positions", async () => {
  const w = liveWindow(NOW);
  const two = [w.end - 300, w.end - 600].map((at) => ({
    icaoId: "LFPG",
    obsTime: at,
    lon: 2.55,
    lat: 49,
    rawOb: "not kept",
  }));
  const r = await fetchMetar(
    {
      ...fakeDeps({ zones: ["FR"] }),
      fetch: () => Promise.resolve(Response.json(two)),
    },
    ["FR", "GB"],
    w,
  );
  expect(r.counts).toMatchObject({
    byZone: { FR: { reported: 1, expected: 1 }, GB: { reported: 0, expected: 1 } },
    publicSites: [{ station: "LFPG", zone: "FR", lastReportAt: w.end - 300 }],
  });
  expect(r.files).toEqual({});
  expect(JSON.stringify(r)).not.toContain("rawOb");
});
