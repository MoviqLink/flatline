/** The command line with fake IO: files in memory, a scripted receiver, a scripted clock. */
import type { SentinelReport } from "@flatline/compact";
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { runCli, USAGE } from "./cli.ts";
import type { CliIO } from "./cli.ts";
import type { SendResult } from "./delivery.ts";

const ZONE = "ES";
const ARGS = ["--power-stdin", "--zone", ZONE, "--deliver", "http://127.0.0.1:9/in"];

function harness(input: string, receiver: (r: SentinelReport) => SendResult) {
  const files = new Map<string, string>();
  const delivered: SentinelReport[] = [];
  const stdin = new PassThrough();
  const stderr = new PassThrough();
  const err: Buffer[] = [];
  stderr.on("data", (c: Buffer) => err.push(c));
  let clock = 1_000_000;
  const io: CliIO = {
    stdin,
    stderr,
    now: () => (clock += 1),
    nextPoll: () => Promise.resolve(false),
    readText: (p) => files.get(p) ?? null,
    writeText: (p, t) => void files.set(p, t),
    runCommand: () => null,
    delivery: () => ({
      send: (r) => {
        delivered.push(r);
        return Promise.resolve(receiver(r));
      },
    }),
  };
  stdin.end(input);
  return { io, files, delivered, stderr: () => Buffer.concat(err).toString() };
}

describe("node command line, end to end with fakes", () => {
  it("turns stdin readings into reports and delivers them with no id or zone on stderr", async () => {
    const h = harness("1\n1\n0\n0\n0\n1\n", () => ({ status: 200 }));
    expect(await runCli(ARGS, h.io)).toBe(0);
    expect(h.delivered.map((r) => r.charging)).toEqual([true, false]);
    const [first, second] = h.delivered;
    expect(Object.keys(first ?? {}).sort()).toEqual(["charging", "id", "t", "zone"]);
    expect(second?.id).toBe(first?.id);
    expect(second?.zone).toBe(ZONE);
    expect(h.stderr()).toBe("node: rejected reports: 0\n");
    expect(h.stderr()).not.toContain(first?.id ?? "?");
    expect(h.files.get("flatline-node-id")).toBe(`${first?.id ?? "?"}\n`);
    expect(h.files.get("flatline-node-queue.ndjson")).toBe("");
  });

  it("queues what it cannot deliver, in order, and exits 0 leaving it on disk", async () => {
    const h = harness("1\n0\n0\n0\n", () => ({ networkError: true }));
    expect(await runCli(ARGS, h.io)).toBe(0);
    const lines = (h.files.get("flatline-node-queue.ndjson") ?? "").trim().split("\n");
    expect(lines.map((l) => (JSON.parse(l) as { kind: string }).kind)).toEqual(["beat", "change"]);
    expect(h.stderr()).not.toContain(ZONE);
  });

  it("reports an unknown reading once on stderr and makes no report for it", async () => {
    const h = harness("1\nbanana\n", () => ({ status: 200 }));
    await runCli(ARGS, h.io);
    expect(h.delivered).toHaveLength(1);
    expect(h.stderr().split("\n")[0]).toBe("node: power reading unknown, no report made");
  });
});

describe("node command line, wrong invocation exits 2 with one usage line", () => {
  it.each([
    ["no --deliver", ["--power-stdin", "--zone", "ES"]],
    ["no power source", ["--zone", "ES", "--deliver", "http://x/y"]],
    [
      "two power sources",
      ["--power-stdin", "--power-file", "p", "--zone", "ES", "--deliver", "http://x/y"],
    ],
    [
      "an address as zone",
      ["--power-stdin", "--zone", "12 Main Street", "--deliver", "http://x/y"],
    ],
    ["a deliver value that is not a URL", ["--power-stdin", "--zone", "ES", "--deliver", "file"]],
    ["an unknown option", [...ARGS, "--radio-line"]],
  ])("%s", async (_name, argv) => {
    const h = harness("", () => ({ status: 200 }));
    expect(await runCli(argv, h.io)).toBe(2);
    expect(h.stderr()).toBe(`${USAGE}\n`);
    expect(h.files.size).toBe(0);
  });
});
