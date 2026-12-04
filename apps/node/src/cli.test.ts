/** The command line with fake IO: files in memory, a scripted receiver, a scripted clock. */
import type { SentinelReport } from "@flatline/compact";
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { runCli, USAGE } from "./cli.ts";
import type { CliIO } from "./cli.ts";
import type { SendResult } from "./delivery.ts";
import { parseNutStatus } from "./nut-power.ts";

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
    ["a remote UPS name", ["--power-nut", "ups@server", "--nut-status-file", "local.json"]],
    ["a snapshot for a different source", [...ARGS, "--nut-status-file", "local.json"]],
    [
      "a snapshot that would overwrite the queue",
      [
        "--power-nut",
        "ups",
        "--zone",
        ZONE,
        "--deliver",
        "http://127.0.0.1:9/in",
        "--nut-status-file",
        "flatline-node-queue.ndjson",
      ],
    ],
    ["an unknown option", [...ARGS, "--radio-line"]],
  ])("%s", async (_name, argv) => {
    const h = harness("", () => ({ status: 200 }));
    expect(await runCli(argv, h.io)).toBe(2);
    expect(h.stderr()).toBe(`${USAGE}\n`);
    expect(h.files.size).toBe(0);
  });
});

describe("read-only local NUT adapter", () => {
  it.each([
    ["OB DISCHRG LB", { state: "battery" }],
    ["OL CHRG", { state: "utility" }],
    ["OL TRIM CHRG", { state: "utility", reason: "voltage-regulation" }],
    ["OL BOOST", { state: "utility", reason: "voltage-regulation" }],
    ["OB CAL", { state: "unknown", reason: "self-test" }],
    ["OB TEST", { state: "unknown", reason: "self-test" }],
    ["OL OB", { state: "unknown", reason: "ambiguous" }],
    ["OL DISCHRG", { state: "unknown", reason: "ambiguous" }],
    ["OB BOOST", { state: "unknown", reason: "ambiguous" }],
    ["OL TRIM BOOST", { state: "unknown", reason: "ambiguous" }],
    ["OB NEWFLAG", { state: "unknown", reason: "ambiguous" }],
    ["OL FSD", { state: "unknown", reason: "ambiguous" }],
    ["WAIT", { state: "unknown", reason: "unavailable" }],
    [" ", { state: "unknown", reason: "unavailable" }],
  ])("interprets %j conservatively", (value, expected) => {
    expect(parseNutStatus(value)).toEqual(expected);
  });

  it("writes only the local observation when no receiver is configured", async () => {
    const h = harness("", () => ({ status: 200 }));
    expect(
      await runCli(["--power-nut", "local-ups", "--nut-status-file", "state.json"], {
        ...h.io,
        readNutStatus: (name) => {
          expect(name).toBe("local-ups");
          return "OB CAL";
        },
      }),
    ).toBe(0);
    expect(h.delivered).toEqual([]);
    expect([...h.files.keys()]).toEqual(["state.json"]);
    expect(JSON.parse(h.files.get("state.json") ?? "")).toEqual({
      observedAt: 1_000_001,
      source: "nut",
      state: "unknown",
      reason: "self-test",
    });
    expect(h.stderr()).toBe("");
  });

  it("preserves an existing file that is not a UPS snapshot", async () => {
    const h = harness("", () => ({ status: 200 }));
    h.files.set("other.json", "{}\n");
    expect(
      await runCli(["--power-nut", "ups", "--nut-status-file", "other.json"], {
        ...h.io,
        readNutStatus: () => {
          throw new Error("unreadable private value");
        },
      }),
    ).toBe(0);
    expect(h.files.get("other.json")).toBe("{}\n");
    expect(h.stderr()).toBe("node: the local UPS status file could not be written\n");
  });

  it("records battery on the local observation without claiming a mains failure in legacy reports", async () => {
    const h = harness("", () => ({ status: 200 }));
    const observations: unknown[] = [];
    const readings = [
      "OL",
      "OB",
      "OB",
      "OB TEST",
      "OB",
      "OB LB",
      "OB DISCHRG",
      "OL BOOST",
      "OL",
      "OL",
    ];
    expect(
      await runCli(
        [
          "--power-nut",
          "ups",
          "--nut-status-file",
          "state.json",
          "--zone",
          ZONE,
          "--deliver",
          "http://127.0.0.1:9/in",
        ],
        {
          ...h.io,
          readNutStatus: () => readings.shift() ?? null,
          nextPoll: () => Promise.resolve(readings.length > 0),
          writeText: (path, text) => {
            h.io.writeText(path, text);
            if (path === "state.json") observations.push(JSON.parse(text));
          },
        },
      ),
    ).toBe(0);
    expect(h.delivered.map((sample) => [sample.charging, sample.t])).toEqual([[true, 1_000_002]]);
    expect(observations).toContainEqual({ observedAt: 1_000_006, source: "nut", state: "battery" });
    expect(JSON.parse(h.files.get("state.json") ?? "")).toEqual({
      observedAt: 1_000_011,
      source: "nut",
      state: "utility",
    });
  });

  it("preserves offline UPS transfers across restart without recording the same state twice", async () => {
    const h = harness("", () => ({ networkError: true }));
    const readings = ["OL", "OL", "OB", "OB", null, "OL"];
    const args = ["--power-nut", "ups", "--nut-status-file", "state.json"];
    const io = {
      ...h.io,
      readNutStatus: () => readings.shift() ?? null,
      nextPoll: () => Promise.resolve(readings.length > 0),
    };
    expect(await runCli(args, io)).toBe(0);
    const file = "state.json.events.json";
    const original = h.files.get(file);
    expect(JSON.parse(original ?? "")).toEqual([
      { source: "nut", state: "utility", observedAt: 1_000_001 },
      { source: "nut", state: "battery", observedAt: 1_000_003 },
      { source: "nut", state: "utility", observedAt: 1_000_006 },
    ]);
    readings.push("OL");
    expect(await runCli(args, io)).toBe(0);
    expect(h.files.get(file)).toEqual(original);
    expect(h.delivered).toEqual([]);
  });

  it("retries an unwritten transfer with its original observation time", async () => {
    const h = harness("", () => ({ status: 200 }));
    const readings = ["OL", "OB", "OL"];
    let writes = 0;
    expect(
      await runCli(["--power-nut", "ups", "--nut-status-file", "state.json"], {
        ...h.io,
        readNutStatus: () => readings.shift() ?? null,
        nextPoll: () => Promise.resolve(readings.length > 0),
        writeText: (path, text) => {
          if (path === "state.json.events.json" && ++writes === 2) throw new Error("disk busy");
          h.io.writeText(path, text);
        },
      }),
    ).toBe(0);
    expect(JSON.parse(h.files.get("state.json.events.json") ?? "")).toEqual([
      { source: "nut", state: "utility", observedAt: 1_000_001 },
      { source: "nut", state: "battery", observedAt: 1_000_002 },
      { source: "nut", state: "utility", observedAt: 1_000_003 },
    ]);
  });
});
