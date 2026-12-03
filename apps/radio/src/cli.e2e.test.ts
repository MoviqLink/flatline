/**
 * End to end: the command line against the hand-made replay bundle on disk, once through
 * `runCli` with streams and once as a real child process (`node src/main.ts`).
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import { validateReplayBundle } from "@flatline/catalog-types";
import { beforeAll, describe, expect, it } from "vitest";
import { parseAt, runCli, USAGE } from "./cli.ts";
import type { CliIO } from "./cli.ts";

const BUNDLE_PATH = fileURLToPath(new URL("../examples/hand-made-bundle.json", import.meta.url));
const MAIN_PATH = fileURLToPath(new URL("./main.ts", import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const TSC_PATH = fileURLToPath(
  new URL("../../../node_modules/typescript/bin/tsc", import.meta.url),
);
const AT = "2025-04-28T10:45:00Z";
const LONG_ES =
  "FL1.REC ES 20250428T1045Z CONFIRMED KIND=ELECTRICAL P0.93 D0.15 I0.11-0.19 B3 SINCE=20250428T1030Z";
const SHORT_ES = "FL1.REC ES 20250428T1045Z CONFIRMED EL P0.93 D0.15 I0.11-0.19";

async function run(argv: string[], input: string, now = () => 0) {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const out: Buffer[] = [];
  const err: Buffer[] = [];
  stdout.on("data", (c: Buffer) => out.push(c));
  stderr.on("data", (c: Buffer) => err.push(c));
  const io: CliIO = {
    stdin,
    stdout,
    stderr,
    now,
    readFile: (p) => readFileSync(p, "utf8"),
  };
  stdin.end(input);
  const code = await runCli(argv, io);
  return { code, out: Buffer.concat(out).toString(), err: Buffer.concat(err).toString() };
}

describe("the example bundle", () => {
  it("passes validateReplayBundle", () => {
    expect(validateReplayBundle(JSON.parse(readFileSync(BUNDLE_PATH, "utf8"))).ok).toBe(true);
  });
});

describe("gateway command line, replay source", () => {
  const args = ["--replay", BUNDLE_PATH, "--at", AT];

  it("answers one line per input line, in order, without the sender", async () => {
    const r = await run(args, "ES\nES SHORT\nhandset-7\tES\nPT\n");
    expect(r.code).toBe(0);
    expect(r.out).toBe([LONG_ES, SHORT_ES, LONG_ES, "No answer for PT.", ""].join("\n"));
    expect(r.out).not.toContain("handset-7");
    expect(r.err).toBe("");
  });

  it("writes consecutive lines for a multi-line reply and one not-understood line for noise", async () => {
    const r = await run(args, "ES CREDITS\nwhat is this\n");
    expect(r.out.split("\n").slice(0, 2)).toEqual([
      "Test credit line",
      expect.stringMatching(/\S/),
    ]);
    expect(r.out.split("\n")).toHaveLength(3);
  });

  it("answers an over-length line as not understood and writes nothing for no input", async () => {
    const long = `ES${" ".repeat(600)}`;
    const r = await run(args, `${long}\n`);
    expect(r.out.split("\n")).toHaveLength(2);
    expect(r.out).not.toContain("FL1");
    expect((await run(args, "")).out).toBe("");
  });

  it("answers the zone with no result yet as no answer before the first bin", async () => {
    const r = await run(["--replay", BUNDLE_PATH, "--at", "2025-04-28T10:00:00Z"], "ES\n");
    expect(r.out).toBe("No answer for ES.\n");
  });

  it("turns a flood from one sender into one wait line, then the station-wide empty line", async () => {
    const r = await run(args, `a\tES\n`.repeat(22));
    const lines = r.out.split("\n");
    expect(lines.slice(0, 20).every((l) => l === LONG_ES)).toBe(true);
    expect(lines[20]).toMatch(/^FL1 WAIT \d+S$/);
  });
});

describe("gateway command line, invocation errors", () => {
  it.each([
    [[]],
    [["--api", "http://x", "--replay", BUNDLE_PATH, "--at", AT]],
    [["--replay", "f"]],
  ])("exits 2 with one usage line for %j", async (argv) => {
    const r = await run(argv, "");
    expect(r.code).toBe(2);
    expect(r.err).toBe(`${USAGE}\n`);
  });

  it("exits 1 for a bundle that is not valid, without echoing its content", async () => {
    const r = await run(["--replay", fileURLToPath(import.meta.url), "--at", AT], "");
    expect(r.code).toBe(1);
    expect(r.err.split("\n")).toHaveLength(2);
  });

  it("reads --at as epoch seconds or ISO 8601 with a zone", () => {
    expect(parseAt("1745837100")).toBe(1745837100);
    expect(parseAt(AT)).toBe(1745837100);
    expect(parseAt("yesterday")).toBeNull();
  });
});

describe("gateway as a child process", () => {
  // The child process loads the two libraries from dist/, which the vitest aliases do not reach.
  beforeAll(() => {
    const built = spawnSync(
      process.execPath,
      [TSC_PATH, "-b", "packages/catalog-types", "packages/compact"],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
      },
    );
    expect(built.status, built.stdout + built.stderr).toBe(0);
  }, 120_000);

  it("answers on stdout and exits 0 at end of input", () => {
    const r = spawnSync("node", [MAIN_PATH, "--replay", BUNDLE_PATH, "--at", AT], {
      input: "ES SHORT\n",
      encoding: "utf8",
    });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`${SHORT_ES}\n`);
  });
});
