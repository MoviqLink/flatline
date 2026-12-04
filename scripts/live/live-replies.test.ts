// The replies of the sources as they really are (3 December 2026), with invented values.
import { parseDemand } from "@flatline/adapters";
import { describe, expect, it } from "vitest";
import { liveWindow } from "./fetch-window.ts";
import { fetchRee } from "./sources-grid.ts";
import { Collector } from "./http.ts";
import type { FetchDeps } from "./http.ts";
import { madridWallClock, reshapeRee } from "./ree-reshape.ts";
import { ran } from "./run-testkit.ts";
import { fakeDeps, reeReply } from "./testkit.ts";

const NOW_REE = 1796269310;

const reply = (): unknown => ({
  data: { attributes: { title: "t", "last-update": "2026-12-03T04:42:05.000+01:00" } },
  included: [
    {
      attributes: {
        title: "Real",
        values: [
          { value: 25100, percentage: 1, datetime: "2026-12-03T03:35:00.000+01:00" },
          { value: 25200, percentage: 1, datetime: "2026-12-03T03:40:00.000+01:00" },
        ],
      },
    },
    {
      attributes: {
        title: "Prevista",
        values: [{ value: 25300, percentage: 1, datetime: "2026-12-03T03:40:00.000+01:00" }],
      },
    },
    {
      attributes: {
        title: "Programada",
        values: [{ value: 25400, percentage: 1, datetime: "2026-12-03T03:40:00.000+01:00" }],
      },
    },
    {
      attributes: {
        title: "Programada total",
        values: [{ value: 999999, percentage: 1, datetime: "2026-12-03T03:40:00.000+01:00" }],
      },
    },
  ],
});

describe("Red Eléctrica: Madrid time", () => {
  it("is one hour ahead of UTC in winter and two in summer", () => {
    expect(madridWallClock(Date.UTC(2026, 11, 2, 19, 40) / 1000)).toBe("2026-12-02T20:40");
    expect(madridWallClock(Date.UTC(2026, 6, 2, 19, 40) / 1000)).toBe("2026-07-02T21:40");
  });

  it("asks for the window in the wall-clock time of Madrid", async () => {
    const deps = fakeDeps({ zones: ["ES"] }, NOW_REE);
    await fetchRee(deps, ["ES"], liveWindow(NOW_REE));
    const url = deps.calls.find((u) => u.includes("apidatos.ree.es")) ?? "";
    expect(url).toContain("start_date=2026-12-02T20:40&end_date=2026-12-03T04:40&time_trunc=hour");
  });
});

describe("Red Eléctrica: the reply is reshaped for the adapter", () => {
  it("is read by parseDemand, in UTC, with lastUpdate unaltered", () => {
    const r = parseDemand(reshapeRee(reply()), "ES");
    if (!r.ok) throw new Error("not read");
    expect(r.witness.lastUpdate).toBe("2026-12-03T04:42:05.000+01:00");
    const real = r.witness.series.find((s) => s.signal === "real");
    const points = real?.kind === "irregular" ? real.points : [];
    expect(points.map((p) => p.t)).toEqual([
      Date.UTC(2026, 11, 3, 2, 35) / 1000,
      Date.UTC(2026, 11, 3, 2, 40) / 1000,
    ]);
    expect(points.map((p) => p.value)).toEqual([25100, 25200]);
    const forecast = r.witness.series.find((s) => s.signal === "forecast");
    expect(forecast?.kind === "irregular" ? forecast.points[1]?.value : null).toBe(25300);
    expect(JSON.stringify(reshapeRee(reply()))).not.toContain("999999");
  });

  it("stores an unknown shape unchanged, and the adapter rejects it", () => {
    const odd = { unexpected: true };
    expect(reshapeRee(odd)).toBe(odd);
    expect(parseDemand(reshapeRee(odd), "ES").ok).toBe(false);
  });
});

describe("a country energy-charts does not serve", () => {
  const depsWith = (status: number): FetchDeps => ({
    fetch: (() => Promise.resolve(new Response("no", { status }))) as typeof fetch,
    pause: () => Promise.resolve(),
    timeoutMs: 1000,
  });

  it("is absent for 400 and 404, a failure for 500", async () => {
    const c = new Collector("energy-charts");
    const opts = { absentStatuses: [400, 404] };
    await c.take(depsWith(400), "https://x/a", "p/al.json", "AL", opts);
    await c.take(depsWith(404), "https://x/b", "p/me.json", "ME", opts);
    await c.take(depsWith(500), "https://x/c", "p/xx.json", "XX", opts);
    const r = c.result();
    expect(r.absent).toEqual({
      AL: "energy-charts has no data for this zone (HTTP 400).",
      ME: "energy-charts has no data for this zone (HTTP 404).",
    });
    expect(r.note).toBe("XX: HTTP 500");
  });
});

describe("a whole snapshot over the replies in their real shape", () => {
  it("places probes in beacon cells", async () => {
    const r = await ran({ zones: ["DE", "ES"], dark: { DE: { share: 0.5, fromBin: 60 } } });
    const bundle = r.files.get("live/state.json");
    const cells = (JSON.parse(bundle ?? "{}") as { beaconCells?: Record<string, unknown[]> })
      .beaconCells;
    expect(Object.values(cells ?? {}).some((l) => l.length > 0)).toBe(true);
  });

  it("shows the demand of real from Red Eléctrica, with its credit line", async () => {
    const r = await ran({ zones: ["ES", "DE"], ree: "ok" });
    const g = r.state.grid["ES"];
    if (g === undefined || !("demand" in g)) throw new Error("no grid feed");
    expect(g.demand.sourceId).toEqual(["ree"]);
    expect(g.generation).toBeNull();
    expect(r.state.sources["ree"]?.answered).toBe(true);
    expect(r.state.sources["ree"]?.creditLine).toBe(
      "Source: Red Eléctrica de España. Last updated 2026-12-03T04:42:05.000+01:00",
    );
    expect(r.state.zones["ES"]?.missingWitnesses).not.toContain("ree");
    expect(reeReply(1796300000)).toBeDefined();
  });

  it("publishes where the electricity comes from, read from the answer the load comes in", async () => {
    const r = await ran({ zones: ["ES", "DE"], grid: ["ES"], ree: "ok" });
    const g = r.state.grid["ES"];
    if (g === undefined || !g.operatorFeed) throw new Error("no grid feed");
    expect(g.demand.sourceId).toEqual(["ree"]);
    const mix = g.generation;
    expect(mix?.sources.map((s) => s.name)).toEqual(["Nuclear", "Wind onshore", "Solar"]);
    expect(mix?.total.value).toBe(mix?.sources.reduce((s, x) => s + x.power.value, 0));
    expect(mix?.total.sourceId).toEqual(["energy-charts"]);
    expect(r.state.grid["DE"]).toMatchObject({ operatorFeed: false });
  });

  it("names a reply that could not be read", async () => {
    const r = await ran({ zones: ["ES", "DE"], ree: "unreadable" });
    expect(r.state.sources["ree"]?.answered).toBe(false);
    expect(r.state.sources["ree"]?.note).toContain("It answered, but its reply could not be read.");
  });
});
