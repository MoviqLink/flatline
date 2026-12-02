import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { controlCountries, windowName } from "./controls.ts";
import { run, type FetchDeps } from "./run.ts";

const ONSET = Date.parse("2025-04-28T10:33:00Z") / 1000;
const WEEK = 7 * 24 * 3600;
const SUFFIXES = ["", ".minus1w", ".minus2w", ".minus3w"];

let root: string;

function probe(cc: string, status: string, n: number) {
  return Array.from({ length: n }, () => ({ country_code: cc, status_name: status }));
}

/** ES and PT have 10 Connected probes; FR has 9; DE has 12 but none connected. */
function archive(): Buffer {
  const objects = [
    ...probe("ES", "Connected", 10),
    ...probe("PT", "Connected", 11),
    ...probe("FR", "Connected", 9),
    ...probe("DE", "Disconnected", 12),
  ];
  return gzipSync(JSON.stringify({ objects }));
}

async function setup(ids: readonly string[], writeProbes = true): Promise<void> {
  await mkdir(join(root, "reference"), { recursive: true });
  const events = ids.map((id) => ({
    id,
    assumedOnsetUtc: "2025-04-28T10:33:00Z",
    countries: ["ES"],
  }));
  await writeFile(join(root, "reference", "events.json"), JSON.stringify(events));
  if (!writeProbes) return;
  for (const id of ids) {
    await mkdir(join(root, `fixtures/ripe-atlas/${id}`), { recursive: true });
    for (const s of SUFFIXES) {
      await writeFile(join(root, `fixtures/ripe-atlas/${id}/probes${s}.json.gz`), archive());
    }
  }
}

interface Seen {
  url: string;
  signalGiven: boolean;
}

function deps(
  seen: Seen[],
  respond: (url: string, signal: AbortSignal | undefined) => Promise<Response>,
  timeoutMs?: number,
): FetchDeps {
  return {
    fetch: ((input: unknown, init?: RequestInit) => {
      const url = String(input);
      seen.push({ url, signalGiven: init?.signal != null });
      return respond(url, init?.signal ?? undefined);
    }) as typeof globalThis.fetch,
    pause: () => Promise.resolve(),
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
  };
}

const okResponse = () => Promise.resolve(new Response('{"data":[],"error":null}', { status: 200 }));
const isControls = (url: string) => /\/country\/[A-Z]{2},/.test(url);

async function controlFiles(): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(join(root, "fixtures/ioda"), {
    withFileTypes: true,
    recursive: true,
  })) {
    if (e.isFile() && e.name.startsWith("controls")) {
      out.push(join(e.parentPath, e.name).slice(root.length + 1));
    }
  }
  return out.sort();
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "fixtures-controls-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("controlCountries", () => {
  it("keeps every country with at least 10 Connected probes, affected ones included", () => {
    const parsed = JSON.parse(
      JSON.stringify({
        objects: [
          ...probe("ES", "Connected", 10),
          ...probe("FR", "Connected", 9),
          ...probe("DE", "Disconnected", 12),
          ...probe("PT", "Connected", 11),
        ],
      }),
    );
    expect(controlCountries(parsed)).toEqual(["ES", "PT"]);
  });

  it("rejects an archive without objects", () => {
    expect(() => controlCountries({})).toThrow();
  });
});

describe("IODA controls jobs", () => {
  it("produces 52 requests for 13 events and 4 windows, countries joined by commas", async () => {
    const ids = Array.from({ length: 13 }, (_, i) => `ev${String(i + 1)}`);
    await setup(ids);
    const seen: Seen[] = [];
    const report = await run(deps(seen, okResponse), root);
    const controls = seen.filter((s) => isControls(s.url));
    expect(controls).toHaveLength(52);
    expect(new Set(controls.map((s) => new URL(s.url).pathname))).toEqual(
      new Set(["/v2/signals/raw/country/ES,PT"]),
    );
    expect(await controlFiles()).toHaveLength(52);
    expect(report.failed).toBe(0);
    expect(seen.every((s) => s.signalGiven)).toBe(true);
  });

  it("asks for the event window and the same hours one to three weeks earlier", async () => {
    await setup(["iberia"]);
    const seen: Seen[] = [];
    await run(deps(seen, okResponse), root);
    const controls = seen.filter((s) => isControls(s.url));
    for (const [k, s] of controls.entries()) {
      const q = new URL(s.url).searchParams;
      expect(Number(q.get("from"))).toBe(ONSET - 5 * 3600 - k * WEEK);
      expect(Number(q.get("until"))).toBe(ONSET + 3 * 3600 - k * WEEK);
    }
  });

  it("reports a timeout as the failure of that job only", async () => {
    await setup(["iberia"]);
    const seen: Seen[] = [];
    const hang = (url: string, signal: AbortSignal | undefined): Promise<Response> => {
      const from = Number(new URL(url).searchParams.get("from"));
      if (!isControls(url) || from !== ONSET - 5 * 3600 - 2 * WEEK) return okResponse();
      return new Promise((_, reject) => {
        signal?.addEventListener("abort", () => {
          reject(signal.reason);
        });
      });
    };
    const report = await run(deps(seen, hang, 25), root);
    expect(report.failed).toBe(1);
    expect(report.failures[0]).toMatchObject({
      status: "timeout",
      event: "iberia",
      window: windowName(2),
    });
    expect(report.downloaded).toBe(8);
    expect(await controlFiles()).toEqual([
      "fixtures/ioda/iberia/controls.json",
      "fixtures/ioda/iberia/controls.minus1w.json",
      "fixtures/ioda/iberia/controls.minus3w.json",
    ]);
  });

  it("does not overwrite an existing controls file and sends no request for it", async () => {
    await setup(["iberia"]);
    await mkdir(join(root, "fixtures/ioda/iberia"), { recursive: true });
    const keep = join(root, "fixtures/ioda/iberia/controls.minus1w.json");
    await writeFile(keep, "KEEP");
    const seen: Seen[] = [];
    const report = await run(deps(seen, okResponse), root);
    expect(await readFile(keep, "utf8")).toBe("KEEP");
    expect(seen.filter((s) => isControls(s.url))).toHaveLength(3);
    expect(report.skipped).toBe(1);
  });

  it("names the event and window when the probe file of a window is missing, and goes on", async () => {
    await setup(["iberia"]);
    await rm(join(root, "fixtures/ripe-atlas/iberia/probes.minus3w.json.gz"));
    const seen: Seen[] = [];
    const report = await run(deps(seen, okResponse), root);
    expect(report.failures).toEqual([
      {
        url: "fixtures/ripe-atlas/iberia/probes.minus3w.json.gz",
        status: "probe_file_unreadable",
        event: "iberia",
        window: "minus3w",
      },
    ]);
    expect(seen.filter((s) => isControls(s.url))).toHaveLength(3);
  });
});
