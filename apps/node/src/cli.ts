/**
 * Command line of the node, as a function of its IO so a test can drive it without a process.
 * `main.ts` is the only caller that touches `process`.
 *
 *   node src/main.ts --power-stdin --zone ES --deliver <url> [--id-file <p>] [--queue-file <p>]
 *
 * Exit codes: 0 after the input ends or a stop, 2 for a wrong invocation, 1 when the id file
 * cannot be written. Nothing written to stderr holds the id, the zone or a path.
 */
import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";
import type { DeliveryClient } from "./delivery.ts";
import { parseOptions, USAGE } from "./options.ts";
import type { ReportingConfig } from "./options.ts";
import { nutReading, readPower } from "./power-reader.ts";
import { readNutStatus } from "./nut-power.ts";
import { NutFiles } from "./nut-journal.ts";
import type { PowerReaderIO, Reading } from "./power-reader.ts";
import { initialState, step } from "./program.ts";
import { ReportQueue } from "./queue.ts";
import { loadOrCreateId } from "./id-file.ts";
import { Runner } from "./runner.ts";
import { NODE_SETTINGS } from "./settings.ts";

export { USAGE } from "./options.ts";

export interface CliIO {
  readonly stdin: Readable;
  readonly stderr: Writable;
  /** UTC epoch seconds now, may be fractional. */
  readonly now: () => number;
  /** Wait for the next poll of a file, command or UPS. False when the node must stop. */
  readonly nextPoll: () => Promise<boolean>;
  /** File text, null when there is no file, a throw when it cannot be read. */
  readonly readText: (path: string) => string | null;
  /** Replace a file whole, atomically. */
  readonly writeText: (path: string, text: string) => void;
  /** Exit code, null when the command could not start. */
  readonly runCommand: (command: string) => number | null;
  readonly readNutStatus?: ((name: string) => string | null) | undefined;
  readonly delivery: (url: string) => DeliveryClient;
}

async function setup(config: ReportingConfig, io: CliIO, warn: (line: string) => void) {
  const id = loadOrCreateId({
    read: () => {
      try {
        return io.readText(config.idFile);
      } catch {
        return null;
      }
    },
    write: (text) => io.writeText(config.idFile, text),
  });
  const queue = ReportQueue.load(
    {
      read: () => io.readText(config.queueFile),
      replace: (t) => io.writeText(config.queueFile, t),
    },
    NODE_SETTINGS.queueMaxReports.value,
    warn,
  );
  const runner = new Runner({ queue, client: io.delivery(config.deliverUrl) });
  return { id, runner };
}

export async function runCli(argv: readonly string[], io: CliIO): Promise<number> {
  const warn = (line: string): void => void io.stderr.write(`${line}\n`);
  const parsed = parseOptions(argv);
  if (!parsed.ok) {
    warn(USAGE);
    return 2;
  }
  const { source, reporting, nutStatusFile } = parsed.config;
  let ready = null;
  if (reporting !== null) {
    try {
      ready = await setup(reporting, io, warn);
    } catch {
      warn("node: the id file could not be written");
      return 1;
    }
  }
  if (ready !== null) await ready.runner.submit([], Math.floor(io.now()));
  let state = initialState();
  const tick = async (reading: Reading, now: number): Promise<void> => {
    if (ready === null || reporting === null) return;
    const out = step(state, { reading, now, id: ready.id, zone: reporting.zone });
    state = out.state;
    if (out.diagnostic !== null) warn(out.diagnostic);
    await ready.runner.submit(out.reports, now);
  };
  if (source.kind === "stdin") {
    for await (const line of createInterface({ input: io.stdin })) {
      const reader: PowerReaderIO = {
        readFile: () => null,
        runCommand: () => null,
        readLine: () => line,
      };
      await tick(readPower(source, reader), Math.floor(io.now()));
    }
  } else if (source.kind === "nut") {
    const files = nutStatusFile === undefined ? null : new NutFiles(nutStatusFile, io, warn);
    do {
      const status = readNutStatus(io.readNutStatus, source.name);
      const observedAt = Math.floor(io.now());
      files?.write({ source: "nut", observedAt, ...status });
      await tick(nutReading(status), observedAt);
    } while (await io.nextPoll());
  } else {
    const reader: PowerReaderIO = {
      readFile: (p) => io.readText(p),
      runCommand: io.runCommand,
      readLine: () => null,
    };
    do await tick(readPower(source, reader), Math.floor(io.now()));
    while (await io.nextPoll());
  }
  if (ready !== null) {
    await ready.runner.finish(Math.floor(io.now()));
    warn(`node: rejected reports: ${String(ready.runner.rejected)}`);
  }
  return 0;
}
