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
import type { NodeConfig } from "./options.ts";
import { readPower } from "./power-reader.ts";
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
  /** Wait for the next poll of a file or command. False when the node must stop. */
  readonly nextPoll: () => Promise<boolean>;
  /** File text, null when there is no file, a throw when it cannot be read. */
  readonly readText: (path: string) => string | null;
  /** Replace a file whole, atomically. */
  readonly writeText: (path: string, text: string) => void;
  /** Exit code, null when the command could not start. */
  readonly runCommand: (command: string) => number | null;
  readonly delivery: (url: string) => DeliveryClient;
}

async function setup(config: NodeConfig, io: CliIO, warn: (line: string) => void) {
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
  const { config } = parsed;
  let ready;
  try {
    ready = await setup(config, io, warn);
  } catch {
    warn("node: the id file could not be written");
    return 1;
  }
  const { id, runner } = ready;
  await runner.submit([], Math.floor(io.now()));
  let state = initialState();
  const tick = async (reading: Reading): Promise<void> => {
    const now = Math.floor(io.now());
    const out = step(state, { reading, now, id, zone: config.zone });
    state = out.state;
    if (out.diagnostic !== null) warn(out.diagnostic);
    await runner.submit(out.reports, now);
  };
  if (config.source.kind === "stdin") {
    for await (const line of createInterface({ input: io.stdin })) {
      const reader: PowerReaderIO = {
        readFile: () => null,
        runCommand: () => null,
        readLine: () => line,
      };
      await tick(readPower(config.source, reader));
    }
  } else {
    const reader: PowerReaderIO = {
      readFile: (p) => io.readText(p),
      runCommand: io.runCommand,
      readLine: () => null,
    };
    do await tick(readPower(config.source, reader));
    while (await io.nextPoll());
  }
  await runner.finish(Math.floor(io.now()));
  warn(`node: rejected reports: ${String(runner.rejected)}`);
  return 0;
}
