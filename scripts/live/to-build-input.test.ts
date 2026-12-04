import { describe, expect, it } from "vitest";
import { validateReplayBundle } from "@flatline/catalog-types";
import type { ReplayBundle } from "@flatline/catalog-types";
import { ran } from "./run-testkit.ts";
import { NOW } from "./testkit.ts";
import { rteContext } from "./rte-context.ts";
import { operatorTimes } from "./testkit-grid.ts";

const ZONES = ["DE", "ES", "PT"];

describe("the live bundle", () => {
  it("is of kind live, with its marks, and passes the validator", async () => {
    const r = await ran({ zones: ZONES });
    const b = JSON.parse(r.files.get("live/state.json") as string) as ReplayBundle;
    expect(validateReplayBundle(b).ok).toBe(true);
    expect(b.kind).toBe("live");
    expect(b.name).toMatch(/^Live reading, \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC$/);
    expect(b.generatedAt).toBe(new Date(NOW * 1000).toISOString().replace(".000Z", "Z"));
    expect(b.verifiedAccount).toMatchObject({
      verdict: "no-precise-source",
      quote: null,
      verifiedOnsetUtc: null,
    });
    expect(b.bins).toHaveLength(96);
    expect(b.missingWitnesses).toEqual([
      "elexon",
      "energy-charts",
      "ioda",
      "ree",
      "ripestat",
      "rte",
      "sensor-community",
      "wspr",
    ]);
  });

  it("never calls a zone confirmed from one block alone", async () => {
    const r = await ran({
      zones: ZONES,
      dark: { ES: { share: 1, fromBin: 60 }, PT: { share: 1, fromBin: 60 } },
    });
    for (const z of Object.values(r.state.zones)) expect(z.level).not.toBe("confirmed");
    expect(r.state.zones["ES"]?.level).toBe("watch");
    expect(r.state.zones["ES"]?.supportingBlocks).toEqual(["atlas"]);
    expect(r.state.reading.zonesByLevel).toEqual({ none: 1, watch: 2, confirmed: 0 });
  });

  it("states no time for the return of power", async () => {
    const r = await ran({ zones: ZONES, dark: { ES: { share: 1, fromBin: 60 } } });
    const all = [...r.files.values()].join("\n").toLowerCase();
    expect(all).not.toMatch(/restor|will return|expected back|back at/);
  });
});

describe("France and Great Britain, read from their own operators", () => {
  const ZONES = ["DE", "FR", "GB"];
  const feed = (r: Awaited<ReturnType<typeof ran>>, zone: string) => {
    const g = r.state.grid[zone];
    if (g === undefined || !g.operatorFeed) throw new Error(`no grid feed for ${zone}`);
    return g;
  };

  it("credits the demand and the generation to the operator, both from one time", async () => {
    const r = await ran({ zones: ZONES, operators: "ok", grid: ["DE", "FR"] });
    const { fr, gb } = operatorTimes(NOW);
    for (const [zone, id, at] of [
      ["FR", "rte", fr.at(-1)],
      ["GB", "elexon", gb.at(-1)],
    ] as const) {
      const g = feed(r, zone);
      expect(g.demand).toMatchObject({ sourceId: [id], observedAt: at, certainty: "official" });
      expect(g.generation?.total).toMatchObject({ sourceId: [id], observedAt: at });
      expect(g.generation?.sources.every((s) => s.power.sourceId[0] === id)).toBe(true);
      expect(r.state.sources[id]?.answered).toBe(true);
      expect(r.state.zones[zone]?.missingWitnesses).not.toContain(id);
      expect(r.state.zones[zone]?.level).toBe("none");
    }
    expect(feed(r, "GB").generation?.sources.map((s) => [s.name, s.power.value])).toEqual([
      ["Wind", 14_000],
      ["Fossil gas", 12_010],
      ["Nuclear", 4000],
      ["Biomass", 2000],
      ["Hydro pumped storage", 0],
    ]);
    expect(feed(r, "FR").generation?.total.value).toBe(59_600);
    expect(feed(r, "DE").demand.sourceId).toEqual(["energy-charts"]);
    const day = new Date(NOW * 1000).toISOString().slice(0, 10);
    expect(r.state.sources["rte"]?.creditLine).toMatch(
      new RegExp(`^Source: RTE, ODRE\\. Last updated ${day} \\d\\d:\\d\\d UTC$`),
    );
    expect(r.state.sources["elexon"]?.creditLine).toBe(
      `Contains BMRS data © Elexon Limited copyright and database right ${day.slice(0, 4)}`,
    );
  });

  it("a row an operator is still filling does not read as a fall", async () => {
    const whole = await ran({ zones: ZONES, operators: "ok" });
    const filling = await ran({ zones: ZONES, operators: "filling" });
    for (const zone of ["FR", "GB"]) {
      const [a, b] = [feed(whole, zone), feed(filling, zone)];
      expect(b.demand.observedAt).toBeLessThan(a.demand.observedAt as number);
      expect(b.generation?.total.observedAt).toBe(b.demand.observedAt);
      expect(b.demand.value).toBe(a.series.find((p) => p.t === b.demand.observedAt)?.value);
      expect(b.generation?.total.value).toBe(a.generation?.total.value);
      expect(b.series.filter((p) => p.value !== null && p.value < 40_000)).toEqual([]);
      expect(b.series.filter((p) => p.value === null).length).toBeGreaterThan(
        a.series.filter((p) => p.value === null).length,
      );
      expect(filling.state.zones[zone]?.level).toBe("none");
    }
  });

  it("without an answer of its operator, Great Britain has no feed and says so", async () => {
    const r = await ran({ zones: ZONES });
    expect(r.state.grid["GB"]).toMatchObject({ operatorFeed: false });
    expect(r.state.sources["elexon"]?.answered).toBe(false);
    expect(r.state.sources["elexon"]?.creditLine).toBe(
      "Contains BMRS data © Elexon Limited copyright and database right",
    );
  });
});

it("compares demand and forecast at one interval and accounts for storage in the balance", () => {
  const body = {
    consommation: 65,
    prevision_j: 70,
    taux_co2: 60,
    nucleaire: 76,
    stockage_batterie: -3,
    destockage_batterie: 2,
    ech_physiques: -8,
    pompage: -2,
  };
  const measure = (v: unknown) => (typeof v === "number" ? v : null);
  expect(rteContext(body, NOW, ["nucleaire"], measure)).toMatchObject({
    forecast: 70,
    deviation: -5,
    carbon: 60,
    batteryCharge: 3,
    batteryDischarge: 2,
    balance: 0,
  });
  const missing = { ...body, destockage_batterie: null, consommation: null };
  expect(rteContext(missing, NOW, ["nucleaire"], measure)).toMatchObject({
    forecast: 70,
    deviation: null,
    batteryDischarge: null,
    balance: null,
  });
});
