import { describe, expect, it } from "vitest";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { testCatalog } from "../test-support/test-catalog.js";
import { testScoreboard } from "../test-support/test-scoreboard.js";
import { loadBundle, loadCatalogIndex, loadScoreboard, type FetchLike } from "./loaders.js";

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function recorder(answer: () => Promise<Response>): { fetchImpl: FetchLike; urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    fetchImpl: (url) => {
      urls.push(url);
      return answer();
    },
  };
}

describe("loaders", () => {
  it("loads a valid catalogue, bundle and scoreboard from same-origin relative URLs", async () => {
    const urls: string[] = [];
    const answers = new Map<string, unknown>([
      ["/catalog/index.json", testCatalog],
      ["/catalog/iberia-test.json", iberiaTestBundle],
      ["/validation/scoreboard.json", testScoreboard],
    ]);
    const f: FetchLike = (url) => {
      urls.push(url);
      return Promise.resolve(json(answers.get(url)));
    };
    const [c, b, s] = await Promise.all([
      loadCatalogIndex(f),
      loadBundle("iberia-test.json", f),
      loadScoreboard(f),
    ]);
    expect([c.ok, b.ok, s.ok]).toEqual([true, true, true]);
    expect(urls.sort()).toEqual([...answers.keys()].sort());
    for (const u of urls) expect(u).toMatch(/^\/(?!\/)[^:]*$/);
  });

  it("treats a 404 as missing, not as an error", async () => {
    const { fetchImpl } = recorder(() => Promise.resolve(new Response("", { status: 404 })));
    for (const r of [await loadCatalogIndex(fetchImpl), await loadScoreboard(fetchImpl)]) {
      expect(r).toMatchObject({ ok: false, status: "missing" });
    }
  });

  it("treats an HTML answer as missing", async () => {
    const { fetchImpl } = recorder(() =>
      Promise.resolve(
        new Response("<html></html>", { status: 200, headers: { "content-type": "text/html" } }),
      ),
    );
    expect(await loadCatalogIndex(fetchImpl)).toMatchObject({ ok: false, status: "missing" });
  });

  it("reports invalid JSON as invalid", async () => {
    const { fetchImpl } = recorder(() =>
      Promise.resolve(new Response("{not json", { status: 200 })),
    );
    expect(await loadScoreboard(fetchImpl)).toMatchObject({ ok: false, status: "invalid" });
  });

  it("carries the validator path when a file fails validation", async () => {
    const broken = { ...iberiaTestBundle, kind: "other" };
    const { fetchImpl } = recorder(() => Promise.resolve(json(broken)));
    const r = await loadBundle("x.json", fetchImpl);
    expect(r).toMatchObject({ ok: false, status: "invalid" });
    if (!r.ok) expect(r.reason).toContain("kind");
  });

  it("turns a network error and an HTTP 500 into unreachable without throwing", async () => {
    const down = recorder(() => Promise.reject(new Error("offline")));
    expect(await loadCatalogIndex(down.fetchImpl)).toMatchObject({
      ok: false,
      status: "unreachable",
      reason: "offline",
    });
    const err = recorder(() => Promise.resolve(new Response("", { status: 500 })));
    expect(await loadScoreboard(err.fetchImpl)).toMatchObject({ ok: false, status: "unreachable" });
  });

  it("refuses a bundle path that is not a plain file name, without a request", async () => {
    const { fetchImpl, urls } = recorder(() => Promise.resolve(json({})));
    for (const p of [
      "../x.json",
      "https://evil.example/x.json",
      "//evil.example/x.json",
      "a/b.json",
      "x.txt",
    ]) {
      expect(await loadBundle(p, fetchImpl)).toMatchObject({ ok: false, status: "invalid" });
    }
    expect(urls).toEqual([]);
  });
});
