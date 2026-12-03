import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fetchSources, filesOf } from "./fetch-sources.ts";
import type { FetchDeps } from "./http.ts";
import { liveWindow } from "./fetch-window.ts";
import { fakeDeps, NOW } from "./testkit.ts";

const sourcesDoc = readFileSync(new URL("../../docs/SOURCES.md", import.meta.url), "utf8");
const ZONES = ["ES", "DE", "PT"];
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
      expect(rs).toHaveLength(5);
      expect(answered(rs)).toEqual(down[0] === "atlas.ripe.net" ? [] : ["ripe-atlas"]);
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
    expect(await fetchSources(throwing, ZONES, w)).toHaveLength(5);
  });

  it("carries nothing between calls", async () => {
    const a = await fetchSources(fakeDeps({ zones: ZONES }), ZONES, w);
    const b = await fetchSources(fakeDeps({ zones: ZONES, down: ["atlas.ripe.net"] }), ZONES, w);
    expect(Object.keys(filesOf(a)).length).toBeGreaterThan(0);
    expect(filesOf(b)).toEqual({});
  });
});
