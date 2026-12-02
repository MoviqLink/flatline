import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { exitCodeFor, run, type FetchDeps, type FetchReport } from "./run.ts";

const ONSET = Date.parse("2025-04-28T10:33:00Z") / 1000;
const FROM = ONSET - 5 * 3600;
const UNTIL = ONSET + 3 * 3600;
const WEEK = 7 * 24 * 3600;

let root: string;
let log: string[];
let urls: string[];

function fakeDeps(respond: (url: string) => { status: number; body: string } | Error) {
  const pauses: number[] = [];
  const deps: FetchDeps = {
    fetch: (async (input: unknown) => {
      const url = String(input);
      urls.push(url);
      log.push(`fetch ${new URL(url).host}`);
      const r = respond(url);
      if (r instanceof Error) throw r;
      return new Response(r.body, { status: r.status });
    }) as typeof globalThis.fetch,
    pause: (ms: number) => {
      pauses.push(ms);
      log.push(`pause ${ms}`);
      return Promise.resolve();
    },
  };
  return { deps, pauses };
}

const ok = (url: string) => ({ status: 200, body: `{"u":"${new URL(url).host}"}` });

async function listFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile()) out.push(join(e.parentPath, e.name).slice(dir.length + 1));
  }
  // The probe files are inputs of the controls jobs, not outputs of the run.
  return out.filter((f) => !f.startsWith("fixtures/ripe-atlas/")).sort();
}

/** ES and PT have 10 Connected probes, FR has 9, DE has 12 that are not connected. */
function probeArchive(): Buffer {
  const objects = [
    ...Array.from({ length: 10 }, () => ({ country_code: "ES", status_name: "Connected" })),
    ...Array.from({ length: 10 }, () => ({ country_code: "PT", status_name: "Connected" })),
    ...Array.from({ length: 9 }, () => ({ country_code: "FR", status_name: "Connected" })),
    ...Array.from({ length: 12 }, () => ({ country_code: "DE", status_name: "Disconnected" })),
  ];
  return gzipSync(JSON.stringify({ objects }));
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "fixtures-fetch-"));
  log = [];
  urls = [];
  await mkdir(join(root, "reference"), { recursive: true });
  await writeFile(
    join(root, "reference", "events.json"),
    JSON.stringify([{ id: "iberia", assumedOnsetUtc: "2025-04-28T10:33:00Z", countries: ["ES"] }]),
  );
  await mkdir(join(root, "fixtures/ripe-atlas/iberia"), { recursive: true });
  for (const suffix of ["", ".minus1w", ".minus2w", ".minus3w"]) {
    await writeFile(
      join(root, `fixtures/ripe-atlas/iberia/probes${suffix}.json.gz`),
      probeArchive(),
    );
  }
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("fixtures-fetch run", () => {
  it("writes the nine payloads of one country to the expected paths", async () => {
    const { deps } = fakeDeps(ok);
    const report = await run(deps, root);
    expect(report).toMatchObject({ downloaded: 9, skipped: 0, failed: 0, failures: [] });
    expect(await listFiles(root)).toEqual([
      "fixtures/ioda/iberia/ES.json",
      "fixtures/ioda/iberia/ES.minus1w.json",
      "fixtures/ioda/iberia/ES.minus2w.json",
      "fixtures/ioda/iberia/ES.minus3w.json",
      "fixtures/ioda/iberia/controls.json",
      "fixtures/ioda/iberia/controls.minus1w.json",
      "fixtures/ioda/iberia/controls.minus2w.json",
      "fixtures/ioda/iberia/controls.minus3w.json",
      "fixtures/ripestat/iberia/ES.json",
      "reference/events.json",
    ]);
    const body = await readFile(join(root, "fixtures/ripestat/iberia/ES.json"), "utf8");
    expect(body).toBe('{"u":"stat.ripe.net"}');
  });

  it("requests the event window and the same hours one to three weeks earlier", async () => {
    const { deps } = fakeDeps(ok);
    await run(deps, root);
    const ioda = urls.filter((u) => u.includes("/country/ES?"));
    expect(ioda).toHaveLength(4);
    for (const [i, u] of ioda.entries()) {
      const q = new URL(u).searchParams;
      expect(Number(q.get("from"))).toBe(FROM - i * WEEK);
      expect(Number(q.get("until"))).toBe(UNTIL - i * WEEK);
    }
  });

  it("sends sourceapp and resolution=5m on every RIPEstat request", async () => {
    const { deps } = fakeDeps(ok);
    await run(deps, root);
    const stat = urls.filter((u) => u.includes("stat.ripe.net"));
    expect(stat).toHaveLength(1);
    for (const u of stat) {
      const q = new URL(u).searchParams;
      expect(q.get("sourceapp")).toBe("flatline-observatory");
      expect(q.get("resolution")).toBe("5m");
      expect(q.get("starttime")).toBe("2025-04-28T05:33");
      expect(q.get("endtime")).toBe("2025-04-28T13:33");
    }
  });

  it("pauses 2000 ms before a request to a host already used, per host", async () => {
    const { deps, pauses } = fakeDeps(ok);
    await run(deps, root);
    // 8 IODA requests (4 per country, 4 controls) need 7 pauses; the one RIPEstat request needs none.
    expect(pauses).toEqual([2000, 2000, 2000, 2000, 2000, 2000, 2000]);
    const ioda = "fetch api.ioda.inetintel.cc.gatech.edu";
    expect(log).toEqual([
      ioda,
      "pause 2000",
      ioda,
      "pause 2000",
      ioda,
      "pause 2000",
      ioda,
      "fetch stat.ripe.net",
      "pause 2000",
      ioda,
      "pause 2000",
      ioda,
      "pause 2000",
      ioda,
      "pause 2000",
      ioda,
    ]);
  });

  it("paces each host independently across countries", async () => {
    await writeFile(
      join(root, "reference", "events.json"),
      JSON.stringify([
        { id: "iberia", assumedOnsetUtc: "2025-04-28T10:33:00Z", countries: ["ES", "PT"] },
      ]),
    );
    const { deps, pauses } = fakeDeps(ok);
    await run(deps, root);
    // 12 IODA requests (8 + 4 controls): 11 pauses. 2 RIPEstat requests: 1 pause.
    expect(pauses).toHaveLength(12);
    const lastStat = log.lastIndexOf("fetch stat.ripe.net");
    expect(log[lastStat - 1]).toBe("pause 2000");
    expect(log.filter((l) => l === "fetch stat.ripe.net")).toHaveLength(2);
  });

  it("leaves an existing file unchanged, sends no request for it and counts it as skipped", async () => {
    const existing = join(root, "fixtures/ioda/iberia/ES.json");
    await mkdir(join(root, "fixtures/ioda/iberia"), { recursive: true });
    await writeFile(existing, "KEEP");
    const { deps } = fakeDeps(ok);
    const report = await run(deps, root);
    expect(report).toMatchObject({ downloaded: 8, skipped: 1, failed: 0 });
    expect(await readFile(existing, "utf8")).toBe("KEEP");
    expect(urls).toHaveLength(8);
    expect(urls.some((u) => u.includes("/country/ES?"))).toBe(true);
    expect(
      urls.some(
        (u) => u.includes("/country/ES?") && new URL(u).searchParams.get("from") === String(FROM),
      ),
    ).toBe(false);
  });

  it("sends no request and no pause when everything exists", async () => {
    const first = fakeDeps(ok);
    await run(first.deps, root);
    log = [];
    urls = [];
    const second = fakeDeps(ok);
    const report = await run(second.deps, root);
    expect(report).toMatchObject({ downloaded: 0, skipped: 9, failed: 0 });
    expect(urls).toEqual([]);
    expect(second.pauses).toEqual([]);
  });

  it("writes nothing for a failed request, reports its path and status, and continues", async () => {
    const { deps } = fakeDeps((url) =>
      url.includes("/country/ES?") && new URL(url).searchParams.get("from") === String(FROM - WEEK)
        ? { status: 503, body: "busy" }
        : ok(url),
    );
    const report = await run(deps, root);
    expect(report.downloaded).toBe(8);
    expect(report.failed).toBe(1);
    expect(report.failures).toHaveLength(1);
    const failure = report.failures[0];
    expect(failure?.status).toBe(503);
    expect(failure?.url).toMatch(/^\/v2\/signals\/raw\/country\/ES\?/);
    expect(failure?.url).not.toContain("https://");
    const files = await listFiles(root);
    expect(files).not.toContain("fixtures/ioda/iberia/ES.minus1w.json");
    expect(files).toContain("fixtures/ioda/iberia/ES.minus2w.json");
    expect(files).toContain("fixtures/ripestat/iberia/ES.json");
  });

  it("reports a network error without writing and continues", async () => {
    const { deps } = fakeDeps((url) =>
      url.includes("stat.ripe.net") ? new Error("down") : ok(url),
    );
    const report = await run(deps, root);
    expect(report.downloaded).toBe(8);
    expect(report.failures).toEqual([
      {
        url: expect.stringContaining("/data/country-routing-stats/data.json"),
        status: "network_error",
      },
    ]);
    expect(await listFiles(root)).not.toContain("fixtures/ripestat/iberia/ES.json");
  });

  it("writes only under fixtures/ioda and fixtures/ripestat", async () => {
    const { deps } = fakeDeps(ok);
    await run(deps, root);
    for (const f of await listFiles(root)) {
      expect(
        f === "reference/events.json" ||
          f.startsWith("fixtures/ioda/") ||
          f.startsWith("fixtures/ripestat/"),
      ).toBe(true);
    }
    expect(await readFile(join(root, "reference/events.json"), "utf8")).toContain("iberia");
  });
});

describe("exitCodeFor", () => {
  const base: FetchReport = { downloaded: 1, skipped: 0, failed: 0, failures: [] };
  it("is 0 when nothing failed", () => {
    expect(exitCodeFor(base)).toBe(0);
  });
  it("is non-zero when a request failed", () => {
    expect(exitCodeFor({ ...base, failed: 1, failures: [{ url: "/x", status: 500 }] })).not.toBe(0);
  });
});
