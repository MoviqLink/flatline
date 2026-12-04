import { countryCounts, radioLocatorQuery } from "./sources-radio-zones.ts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BIN_SECONDS, WINDOW_BINS, liveWindow } from "./fetch-window.ts";
import { fetchSources, filesOf } from "./fetch-sources.ts";
import { operatorOf, reshapeElexon, reshapeRte } from "./operator-reshape.ts";
import { fakeDeps, NOW } from "./testkit.ts";
import { OPERATOR_GAP, OPERATOR_LOAD, operatorReply, operatorTimes } from "./testkit-grid.ts";
import { generationOf, publicPowerPath } from "./to-state-generation.ts";

// Feature: live-reading, Property 1: the window is 96 bins of 300 s ending at the last bin
// **Validates: Requirements 1.1**
describe("live window", () => {
  it("is 96 bins of 300 s that end at the last multiple of 300 not after now", () => {
    fc.assert(
      fc.property(fc.double({ min: 1_000_000_000, max: 2_000_000_000, noNaN: true }), (now) => {
        const w = liveWindow(now);
        expect(w.end % BIN_SECONDS).toBe(0);
        expect(w.end).toBeLessThanOrEqual(now);
        expect(now - w.end).toBeLessThan(BIN_SECONDS);
        expect(w.end - w.start).toBe(WINDOW_BINS * BIN_SECONDS);
        expect(w.lastBin).toBe(w.end - BIN_SECONDS);
        // The reference window of an onset covers [onset - 5 h, onset + 3 h): the same 8 hours.
        expect(w.onset - 5 * 3600).toBe(w.start);
        expect(w.onset + 3 * 3600).toBe(w.end);
      }),
      { numRuns: 200 },
    );
  });
});

describe("the window asked from the operators of France and Great Britain", () => {
  const ZONES = ["DE", "FR", "GB"];
  const w = liveWindow(NOW);
  const answered = (rs: Awaited<ReturnType<typeof fetchSources>>): string[] =>
    rs.filter((r) => r.answered).map((r) => r.id);

  it("asks a zone from its own operator, and from energy-charts only when that one fails", async () => {
    const asked = (calls: readonly string[], cc: string): boolean =>
      calls.some((u) => u.includes(`public_power?country=${cc}`));
    const up = fakeDeps({ zones: ZONES, operators: "ok", grid: ["DE", "FR"] });
    const rs = await fetchSources(up, ZONES, w);
    expect(answered(rs)).toEqual(expect.arrayContaining(["rte", "elexon", "energy-charts"]));
    expect([asked(up.calls, "fr"), asked(up.calls, "gb"), asked(up.calls, "de")]).toEqual([
      false,
      false,
      true,
    ]);
    expect(operatorOf(filesOf(rs)[publicPowerPath("FR")])?.id).toBe("rte");
    expect(operatorOf(filesOf(rs)[publicPowerPath("GB")])?.id).toBe("elexon");
    expect(operatorOf(filesOf(rs)[publicPowerPath("DE")])).toBeNull();
    const down = ["odre.opendatasoft.com", "data.elexon.co.uk"];
    const off = fakeDeps({ zones: ZONES, operators: "ok", grid: ["DE", "FR"], down });
    const fallback = await fetchSources(off, ZONES, w);
    expect(fallback.filter((r) => r.id === "rte" || r.id === "elexon")).toEqual([
      { id: "rte", answered: false, files: {}, note: expect.stringContaining("network error") },
      { id: "elexon", answered: false, files: {}, note: expect.stringContaining("network error") },
    ]);
    expect([asked(off.calls, "fr"), asked(off.calls, "gb")]).toEqual([true, false]);
    expect(operatorOf(filesOf(fallback)[publicPowerPath("FR")])).toBeNull();
  });

  it("leaves out whole a row its operator is still filling, or one with no plant in it", () => {
    const { fr, gb } = operatorTimes(NOW);
    const rte = reshapeRte(operatorReply("https://odre.opendatasoft.com/", NOW, true));
    const elexon = reshapeElexon(
      operatorReply("https://data.elexon.co.uk/generation/outturn/summary", NOW, true),
      operatorReply("https://data.elexon.co.uk/generation/outturn", NOW, true),
    );
    for (const [body, times, floor] of [
      [rte, fr, OPERATOR_LOAD.fr],
      [elexon, gb.filter((_, i) => !OPERATOR_GAP.includes(i)), OPERATOR_LOAD.gb],
    ] as const) {
      expect(body.unix_seconds).toEqual(times.slice(0, -2));
      const load = body.production_types.find((p) => p.name === "Load")?.data ?? [];
      expect(load).toHaveLength(times.length - 2);
      expect(load.every((v) => v !== null && v >= floor)).toBe(true);
      for (const p of body.production_types) expect(p.data).not.toContain(null);
    }
    // Whole answers lose nothing; an answer of another shape gives no row and no figure.
    expect(
      reshapeRte(operatorReply("https://odre.opendatasoft.com/", NOW, false)).unix_seconds,
    ).toEqual(fr);
    expect(reshapeRte({ results: "none" }).unix_seconds).toEqual([]);
    expect(reshapeElexon({ unexpected: true }, null).unix_seconds).toEqual([]);
  });
});

describe("the demand and the trade with the neighbours beside a mix", () => {
  const START = 1_796_271_000;
  const unix_seconds = [0, 1, 2, 3].map((i) => START + i * 900);
  const mixOf = (rows: Record<string, (number | null)[]>) => {
    const production_types = Object.entries(rows).map(([name, data]) => ({ name, data }));
    const files = { [publicPowerPath("ES")]: { unix_seconds, production_types } };
    const answer = { id: "energy-charts", answered: true, note: null, files };
    return generationOf("ES", [answer], START, START + 3 * 900);
  };

  it("are those of the time of the mix, not later ones, and null where none is published", () => {
    const trade = "Cross border electricity trading";
    // Generation stops one step before the end; the demand and the trade go on to the end.
    const mix = mixOf({
      Nuclear: [7000, 7000, 7000, null],
      Load: [6400, 6400, 6400, 9999],
      [trade]: [-600, -600, -600, 1],
    });
    const at = START + 2 * 900;
    expect(mix?.total).toMatchObject({ value: 7000, observedAt: at });
    expect(mix?.load).toMatchObject({ value: 6400, unit: "megawatts", observedAt: at });
    expect(mix?.exchange).toMatchObject({ value: -600, observedAt: at, certainty: "official" });
    const alone = mixOf({ Nuclear: [7000, 7000, 7000, 7000], "Import Balance": [5, 5, 5, 250] });
    expect([alone?.exchange?.value, alone?.load]).toEqual([250, null]);
    expect(mixOf({ Nuclear: [1, 1, 1, 1] })).toMatchObject({ load: null, exchange: null });
  });
});

it("assigns radio locators only when the country agrees at the corners and centre", () => {
  const groups = [
    { locator: "JN17", expected: 4, reported: 2, newest: NOW - 60 },
    { locator: "JN37", expected: 6, reported: 3, newest: NOW - 120 },
    { locator: "", expected: 7, reported: 1, newest: NOW - 180 },
  ];
  expect(countryCounts(groups, ["FR", "CH", "DE"])).toMatchObject({
    byZone: { FR: { expected: 4, reported: 2, newest: NOW - 60 } },
    total: { expected: 17, reported: 6 },
  });
  const sql = radioLocatorQuery(liveWindow(NOW));
  expect(sql).toContain("GROUP BY rx_sign)");
  expect(sql).toMatch(/^SELECT locator, count\(\)/);
});
