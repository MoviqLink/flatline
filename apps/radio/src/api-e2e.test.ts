/**
 * End to end: `--api` against a local http server that serves the files the live reading
 * publishes. The gateway reads `/api/v1/state.json` and nothing else.
 */
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { PassThrough } from "node:stream";
import { validateStateFile } from "@flatline/catalog-types";
import { decodeLine, encodeLine } from "@flatline/compact";
import { afterEach, describe, expect, it } from "vitest";
import { stateFile } from "../../../packages/catalog-types/src/state-testkit.ts";
import type { Loose } from "../../../packages/catalog-types/src/state-testkit.ts";
import { runCli } from "./cli.ts";
import type { CliIO } from "./cli.ts";
import { makeResult } from "./test-support/zone-result.ts";

const GENERATED = Date.parse("2026-12-03T10:03:00Z") / 1000;
const BIN = 1_796_292_000;

const LONG = encodeLine(makeResult(BIN), "long", { origin: "live" });
const SHORT = encodeLine(makeResult(BIN), "short", { origin: "live" });

function build(): Loose {
  if (!LONG.ok || !SHORT.ok) throw new Error("test lines");
  const file = stateFile();
  const es = file["zones"]["ES"] as Loose;
  file["zones"] = {
    ES: {
      ...es,
      level: "confirmed",
      kind: null,
      since: BIN - 900,
      line: LONG.line,
      lineShort: SHORT.line,
    },
    DE: { ...es, name: "Germany", level: "watch", line: null, lineShort: null },
    FR: { ...es, name: "France" },
  };
  file["sources"] = {
    "ripe-atlas": { lastObservationAt: 1200, answered: true, creditLine: "Credit A", note: null },
    wspr: { lastObservationAt: 1200, answered: true, creditLine: "Credit B", note: null },
  };
  return file;
}

const servers: Server[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
});

async function serve(status: number, body: unknown): Promise<{ url: string; paths: string[] }> {
  const paths: string[] = [];
  const server = createServer((req, res) => {
    paths.push(req.url ?? "");
    if (status !== 200 || req.url !== "/api/v1/state.json") {
      res.statusCode = status === 200 ? 404 : status;
      res.end("no");
      return;
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(body));
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, paths };
}

async function ask(url: string, queries: string[], now: number): Promise<string[]> {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const out: Buffer[] = [];
  stdout.on("data", (c: Buffer) => out.push(c));
  const io: CliIO = {
    stdin,
    stdout,
    stderr: new PassThrough(),
    now: () => now,
    readFile: () => "",
  };
  stdin.end(queries.join("\n") + "\n");
  expect(await runCli(["--api", url], io)).toBe(0);
  return Buffer.concat(out)
    .toString()
    .split("\n")
    .filter((l) => l !== "");
}

describe("gateway --api against the published state file", () => {
  it("the test file passes validateStateFile", () => {
    expect(validateStateFile(build()).ok).toBe(true);
  });

  it("relays line, short line, OPEN and CREDITS from the file", async () => {
    const { url, paths } = await serve(200, build());
    const lines = await ask(
      url,
      ["ES", "ES SHORT", "OPEN", "ES CREDITS", "DE", "XX"],
      GENERATED + 60,
    );
    if (!LONG.ok || !SHORT.ok) throw new Error("test lines");
    expect(lines.slice(0, 2)).toEqual([LONG.line, SHORT.line]);
    expect(decodeLine(lines[0] ?? "").ok).toBe(true);
    expect(decodeLine(lines[1] ?? "").ok).toBe(true);
    expect(lines[2]).toBe("Open: ES DE");
    expect(lines.slice(3, 5)).toEqual(["Credit A", "Credit B"]);
    expect(lines.slice(5)).toEqual(["No answer for DE.", "No answer for XX."]);
    expect(new Set(paths)).toEqual(new Set(["/api/v1/state.json"]));
    expect(paths).toHaveLength(1);
  });

  it("answers UNREACHABLE when the server answers 404", async () => {
    const { url } = await serve(404, build());
    expect(await ask(url, ["ES"], GENERATED + 60)).toEqual(["FL1 UNREACHABLE NOCACHE"]);
  });

  it("answers UNREACHABLE for a body of the wrong shape", async () => {
    const { url } = await serve(200, { zones: [] });
    expect(await ask(url, ["ES"], GENERATED + 60)).toEqual(["FL1 UNREACHABLE NOCACHE"]);
  });

  it("answers UNREACHABLE for a closed port", async () => {
    const { url } = await serve(200, build());
    for (const s of servers.splice(0)) await new Promise((r) => s.close(r));
    expect(await ask(url, ["ES"], GENERATED + 60)).toEqual(["FL1 UNREACHABLE NOCACHE"]);
  });

  it("never writes a reading older than staleAfterSeconds as a live line", async () => {
    const { url } = await serve(200, build());
    const lines = await ask(url, ["ES", "OPEN"], GENERATED + 3000);
    expect(lines).toEqual(["FL1 UNREACHABLE AGE=50M", "FL1 UNREACHABLE AGE=50M"]);
  });
});
