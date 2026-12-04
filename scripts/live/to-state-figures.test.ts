import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ZoneResult, ZoneWitness } from "@flatline/engine";
import type { SourceResult } from "./http.ts";
import { ran } from "./run-testkit.ts";
import {
  generationOf,
  isGeneration,
  MIN_COVERAGE,
  publicPowerPath,
} from "./to-state-generation.ts";

const ZONES = ["DE", "ES", "PT"];

describe("a zone with witnesses and no dark-share family", () => {
  it("is written with a source on its probability and no dark share", async () => {
    const r = await ran({ zones: ZONES, down: ["atlas.ripe.net"], grid: ["DE"] });
    expect(r.state.reading.zonesByLevel).toEqual({ none: 1, watch: 0, confirmed: 0 });
    expect(r.state.reading.zonesNoReading).toBe(2);
    const de = r.state.zones["DE"];
    expect(de?.level).toBe("none");
    expect(de?.probability?.sourceId).toEqual(["energy-charts"]);
    expect(de?.darkShare).toBeNull();
    expect(de?.darkShareInterval).toBeNull();
    expect(de?.kind).toBeNull();
    expect(de?.line).toBe("FL1.PRV DE 20261203T1205Z NONE P0.00 D0.00 I0.00-1.00 B0");
    expect(de?.missingWitnesses).toContain("ripe-atlas");
    expect(r.state.sources["ripe-atlas"]?.answered).toBe(false);
    for (const z of ["ES", "PT"]) {
      expect(r.state.zones[z]?.level).toBe("no_reading");
      expect(r.state.zones[z]?.probability).toBeNull();
    }
    expect(r.files.get("lite/DE.html")).toContain("Estimated dark share: none.");
  });

  it("keeps the dark share and its sources when RIPE Atlas answers", async () => {
    const r = await ran({ zones: ZONES, grid: ["DE"] });
    expect(r.state.reading.zonesByLevel).toEqual({ none: 3, watch: 0, confirmed: 0 });
    const de = r.state.zones["DE"];
    expect(de?.probability?.sourceId).toEqual(["ripe-atlas"]);
    expect(de?.darkShare?.sourceId).toEqual(["ripe-atlas"]);
    expect(de?.darkShareInterval?.upper.sourceId).toEqual(["ripe-atlas"]);
  });

  it("gives a null probability when the used families name no source", async () => {
    const { figuresOf } = await import("./to-state-figures.ts");
    const fact = { value: 0, unit: "probability", sourceId: [], observedAt: 1, retrievedAt: 1 };
    const r = {
      pOutage: { ...fact, certainty: "inferred" },
      fusedDarkShare: { ...fact, certainty: "inferred" },
      witnesses: { used: ["grid"] },
    } as unknown as ZoneResult;
    const d = [{ family: "grid", sourceIds: [] }] as unknown as ZoneWitness[];
    expect(figuresOf(r, d)).toEqual({
      probability: null,
      darkShare: null,
      darkShareInterval: null,
    });
  });
});

describe("generation by source", () => {
  const START = 1_796_271_000;
  const N = 8;
  const END = START + (N - 1) * 900;
  const SOURCES = ["Nuclear", "Solar", "Wind onshore", "Fossil gas", "Fossil hard coal", "Battery"];
  const OTHER = ["Load", "Residual load", "Renewable share of load", "Battery Consumption"];
  const MORE = ["Cross border electricity trading", "Import Balance"];
  type Row = readonly (number | null)[];
  const answer = (rows: Record<string, Row>): SourceResult => {
    const unix_seconds = Array.from({ length: N }, (_, i) => START + i * 900);
    const production_types = Object.entries(rows).map(([name, data]) => ({ name, data }));
    const files = { [publicPowerPath("ES")]: { unix_seconds, production_types } };
    return { id: "energy-charts", answered: true, note: null, files };
  };
  const mixOf = (rows: Record<string, Row>, now = END) =>
    generationOf("ES", [answer(rows)], START, now);
  /** `v` at the first `n` times, and no figure after them. */
  const run = (v: number, n = N): Row => Array.from({ length: N }, (_, i) => (i < n ? v : null));
  const megawatts = fc.option(fc.integer({ min: -500, max: 40_000 }), { nil: null });
  const rowsArb = fc.dictionary(
    fc.constantFrom(...SOURCES, ...OTHER, ...MORE),
    fc.array(megawatts, { minLength: N, maxLength: N }),
    { minKeys: 1 },
  );
  /** A source weighs its latest figure, and nothing when that is below zero. */
  const weight = (v: Row): number => Math.max(0, [...v].reverse().find((x) => x !== null) ?? 0);
  const sum = (rows: (readonly [string, Row])[]): number =>
    rows.reduce((s, [, v]) => s + weight(v), 0);

  it("is the latest time with figures for 95 % of the generation, and adds what is above zero", () => {
    expect(SOURCES.every(isGeneration)).toBe(true);
    expect([...OTHER, ...MORE].some(isGeneration)).toBe(false);
    fc.assert(
      fc.property(rowsArb, fc.integer({ min: 0, max: N - 1 }), (rows, until) => {
        const mix = mixOf(rows, START + until * 900);
        const seen = Object.entries(rows)
          .filter(([name]) => SOURCES.includes(name))
          .map(([name, v]) => [name, v.slice(0, until + 1)] as const)
          .filter(([, v]) => v.some((x) => x !== null));
        const at = (i: number) => seen.filter(([, v]) => v[i] !== null);
        let t = -1;
        for (let i = 0; i <= until; i++)
          if (at(i).length > 0 && sum(at(i)) >= MIN_COVERAGE * sum(seen)) t = i;
        if (t < 0 || mix === null) return void expect([t, mix]).toEqual([-1, null]);
        const stamp = { observedAt: START + t * 900, retrievedAt: START + until * 900 };
        expect(mix.sources.map((s) => s.name).sort()).toEqual(
          at(t)
            .map(([n]) => n)
            .sort(),
        );
        const values = mix.sources.map((s) => s.power.value);
        expect(values).toEqual([...values].sort((x, y) => y - x));
        for (const s of mix.sources) {
          expect(s.power.value).toBe(rows[s.name]?.[t]);
          expect(s.power).toMatchObject({ ...stamp, unit: "megawatts", certainty: "official" });
        }
        expect(mix.total.value).toBe(values.reduce((k, v) => k + Math.max(0, v), 0));
        expect(mix.total).toMatchObject({ ...stamp, certainty: "inferred" });
      }),
      { numRuns: 300 },
    );
  });

  it("is not held back by a small source without a figure, and takes no time that lacks a large one", () => {
    const gas = run(26_000);
    const small = mixOf({ "Fossil gas": gas, Solar: run(9000), "Fossil hard coal": run(300, 1) });
    expect(small?.sources.map((s) => s.name)).toEqual(["Fossil gas", "Solar"]);
    expect(small?.total).toMatchObject({ value: 35_000, observedAt: END });
    const large = mixOf({ "Fossil gas": run(26_000, 5), Solar: run(9000) });
    expect(large?.total).toMatchObject({ value: 35_000, observedAt: START + 4 * 900 });
    const after = run(7, 4).map((x) => (x === null ? 7 : null));
    expect(mixOf({ Nuclear: run(7, 4), Solar: after })).toBeNull();
    expect(mixOf({ Load: run(25_000) })).toBeNull();
  });

  it("is null without a readable answer for the zone, and keeps a figure below zero as published", () => {
    const ok = answer({ Nuclear: run(7000), Solar: run(-3), Load: run(25_000) });
    const unread = { ...ok, files: { [publicPowerPath("ES")]: { unexpected: true } } };
    for (const results of [[], [{ ...ok, answered: false }], [unread]])
      expect(generationOf("ES", results, START, END)).toBeNull();
    expect(generationOf("PT", [ok], START, END)).toBeNull();
    const mix = generationOf("ES", [ok], START, END);
    const figures = mix?.sources.map((s) => `${s.name} ${String(s.power.value)}`);
    expect(figures).toEqual(["Nuclear 7000", "Solar -3"]);
    expect(mix?.total).toMatchObject({ value: 7000, sourceId: ["energy-charts"] });
  });
});
