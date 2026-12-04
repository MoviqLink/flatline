import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fetchSources, filesOf } from "./fetch-sources.ts";
import type { FetchDeps, SourceResult } from "./http.ts";
import { liveWindow } from "./fetch-window.ts";
import { SENSOR_DAY_URL, fetchRadio, fetchSensors, radioQuery } from "./sources-devices.ts";
import { fakeDeps, NOW } from "./testkit.ts";
import * as kit from "./testkit-devices.ts";

const sourcesDoc = readFileSync(new URL("../../docs/SOURCES.md", import.meta.url), "utf8");
const ZONES = ["ES", "DE", "PT", "FR", "GB"];
const COUNTED = ["sensor-community", "wspr"];
const w = liveWindow(NOW);
const answered = (rs: Awaited<ReturnType<typeof fetchSources>>): string[] =>
  rs.filter((r) => r.answered).map((r) => r.id);

describe("fetchSources", () => {
  it("asks only hosts that docs/SOURCES.md lists", async () => {
    const deps = fakeDeps({ zones: ZONES });
    await fetchSources(deps, ZONES, w);
    const hosts = new Set(deps.calls.map((u) => new URL(u).host));
    expect(hosts.size).toBeGreaterThan(3);
    for (const h of hosts) expect(sourcesDoc).toContain(h);
  });

  it("uses the IODA and RIPEstat URLs of the fixtures fetcher, for the live window", async () => {
    const deps = fakeDeps({ zones: ZONES });
    await fetchSources(deps, ZONES, w);
    const ioda = deps.calls.find((u) => u.includes("/signals/raw/country/ES"));
    expect(ioda).toContain(`from=${String(w.start)}&until=${String(w.end)}`);
    expect(
      deps.calls.some(
        (u) => u.includes("country-routing-stats") && u.includes("sourceapp=flatline-observatory"),
      ),
    ).toBe(true);
    expect(deps.calls.filter((u) => u.includes("minus"))).toEqual([]);
  });

  it("a source that fails is named and the others still answer", async () => {
    for (const down of [
      ["atlas.ripe.net"],
      ["api.ioda.inetintel.cc.gatech.edu", "stat.ripe.net"],
    ]) {
      const rs = await fetchSources(fakeDeps({ zones: ZONES, down }), ZONES, w);
      expect(rs).toHaveLength(9);
      expect(answered(rs)).toEqual(
        down[0] === "atlas.ripe.net" ? COUNTED : ["ripe-atlas", ...COUNTED],
      );
      expect(rs.filter((r) => !r.answered).every((r) => r.note !== null)).toBe(true);
    }
  });

  it.each([
    ["timeout", Object.assign(new Error("t"), { name: "TimeoutError" }), "timeout"],
    ["network error", new Error("down"), "network error"],
  ])("a %s is a value, not an exception", async (_n, err, reason) => {
    const deps: FetchDeps = {
      fetch: (() => Promise.reject(err)) as typeof fetch,
      pause: () => Promise.resolve(),
      timeoutMs: 5,
    };
    const rs = await fetchSources(deps, ZONES, w);
    expect(answered(rs)).toEqual([]);
    expect(rs.every((r) => r.note?.includes(reason) === true)).toBe(true);
    expect(filesOf(rs)).toEqual({});
  });

  it("a non-2xx answer is a failure and a fetch that throws at once cannot stop the others", async () => {
    const deps: FetchDeps = {
      fetch: (() => Promise.resolve(new Response("no", { status: 503 }))) as typeof fetch,
      pause: () => Promise.resolve(),
      timeoutMs: 5,
    };
    const rs = await fetchSources(deps, ZONES, w);
    expect(rs.every((r) => !r.answered && r.note?.includes("HTTP 503") === true)).toBe(true);
    const throwing: FetchDeps = {
      ...deps,
      fetch: (() => {
        throw new Error("sync");
      }) as typeof fetch,
    };
    expect(await fetchSources(throwing, ZONES, w)).toHaveLength(9);
  });

  it("carries nothing between calls", async () => {
    const a = await fetchSources(fakeDeps({ zones: ZONES }), ZONES, w);
    const b = await fetchSources(fakeDeps({ zones: ZONES, down: ["atlas.ripe.net"] }), ZONES, w);
    expect(Object.keys(filesOf(a)).length).toBeGreaterThan(0);
    expect(filesOf(b)).toEqual({});
  });
});

describe("air sensors and radio receivers: counted, not weighed", () => {
  const each = { reported: kit.PLACES_PER_ZONE - kit.PLACES_QUIET, expected: kit.PLACES_PER_ZONE };
  const serving = (body: (url: string) => unknown): FetchDeps => ({
    fetch: ((u: string) =>
      Promise.resolve(new Response(JSON.stringify(body(u))))) as unknown as typeof fetch,
    pause: () => Promise.resolve(),
    timeoutMs: 5,
  });
  /** Why each source counted nothing; "counted" where one did. */
  const notes = async (...rs: Promise<SourceResult>[]): Promise<unknown[]> =>
    (await Promise.all(rs)).map((r) => (r.answered || r.counts ? "counted" : r.note));

  it("count places per watched zone and receivers over the world, and give the engine no file", async () => {
    const deps = fakeDeps({ zones: [...ZONES, "FR"] });
    const air = await fetchSensors(deps, ["ES", "PT", "KE"], w);
    expect(air.counts?.byZone).toEqual({ ES: each, PT: each, KE: { reported: 0, expected: 0 } });
    expect(air.counts?.total).toEqual({ reported: 2 * each.reported, expected: 2 * each.expected });
    expect(air.counts?.observedAt).toBe(NOW - 30);
    const radio = await fetchRadio(deps, w);
    expect(radio.counts).toMatchObject({ family: "radio", byZone: {}, total: kit.RADIO_COUNTS });
    expect(radio.counts?.observedAt).toBe(w.end - 120);
    expect([air.answered, air.files, radio.answered, radio.files]).toEqual([true, {}, true, {}]);
    expect(deps.calls).toHaveLength(3);
  });

  it("asks the radio source for three numbers over the window, and for no call sign or position", () => {
    const q = radioQuery(w);
    const range = `time >= toDateTime(${String(w.start)}) AND time < toDateTime(${String(w.end)})`;
    expect(q).toContain(`FROM wspr.rx WHERE ${range} FORMAT JSONCompact`);
    expect(q).toContain(`uniqExactIf(rx_sign, time >= toDateTime(${String(w.end - 1200)}))`);
    expect(q.match(/ AS \w+/g)).toEqual([" AS expected", " AS reported", " AS newest"]);
    expect(q).not.toMatch(/GROUP BY|rx_lat|rx_lon|rx_loc|tx_/);
  });

  it("an old, unreadable or impossible answer counts nothing and says why", async () => {
    const old = fakeDeps({ zones: ZONES }, NOW - 3600);
    const dayOld = (u: string): number => (u === SENSOR_DAY_URL ? NOW - 7200 : NOW);
    const late = serving((u) => kit.sensorFile(ZONES, dayOld(u), true));
    const stale = "its newest observation is too old to count";
    expect(
      await notes(fetchSensors(old, ZONES, w), fetchRadio(old, w), fetchSensors(late, ZONES, w)),
    ).toEqual([stale, stale, stale]);
    const junk = serving(() => ({ unexpected: true }));
    const more = serving(() => kit.radioAnswer(NOW, { expected: 5, reported: 6 }));
    const unreadable = "its reply could not be read";
    expect(
      await notes(fetchSensors(junk, ZONES, w), fetchRadio(junk, w), fetchRadio(more, w)),
    ).toEqual([unreadable, unreadable, unreadable]);
  });
});
