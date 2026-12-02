/**
 * Command line of the gateway, as a function of its streams so a test can drive it without a
 * process. `main.ts` is the only caller that touches `process`.
 *
 *   node src/main.ts --api <url>
 *   node src/main.ts --replay <file> --at <time>
 *
 * Exit codes: 0 after stdin ends, 2 for a wrong invocation, 1 when the bundle cannot be used.
 */
import { readFileSync } from "node:fs";
import type { Readable, Writable } from "node:stream";
import { parseArgs } from "node:util";
import { ApiClient, fetchTransport } from "./api-client.ts";
import { runGateway } from "./gateway.ts";
import { RateLimiter } from "./rate-limiter.ts";
import { ReplaySource } from "./replay-source.ts";
import { DEFAULT_RATE_LIMITS } from "./settings.ts";
import type { SourceClient } from "./source-client.ts";

export const USAGE = "usage: main.ts --api <url> | main.ts --replay <file> --at <time>";

export interface CliIO {
  readonly stdin: Readable;
  readonly stdout: Writable;
  readonly stderr: Writable;
  /** UTC epoch seconds now. */
  readonly now: () => number;
  /** Text of a file, or a throw. */
  readonly readFile: (path: string) => string;
}

/** Epoch seconds or an ISO 8601 time with a zone designator. Null when it is neither. */
export function parseAt(text: string): number | null {
  if (/^\d{1,12}$/.test(text)) return Number(text);
  if (!/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:\d{2})$/.test(text)) return null;
  const ms = Date.parse(text);
  return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
}

function fail(io: CliIO, code: number, message: string): number {
  io.stderr.write(`${message}\n`);
  return code;
}

function makeSource(
  values: { api?: string; replay?: string; at?: string },
  io: CliIO,
): SourceClient | string {
  if (values.api !== undefined && values.replay === undefined && values.at === undefined) {
    return new ApiClient(values.api, fetchTransport, io.now);
  }
  if (values.api === undefined && values.replay !== undefined && values.at !== undefined) {
    const at = parseAt(values.at);
    if (at === null) return USAGE;
    try {
      return new ReplaySource(JSON.parse(io.readFile(values.replay)), () => at);
    } catch {
      return "cannot use the replay bundle: unreadable, not JSON or not a valid bundle";
    }
  }
  return USAGE;
}

export async function runCli(argv: readonly string[], io: CliIO): Promise<number> {
  let values: { api?: string; replay?: string; at?: string };
  try {
    values = parseArgs({
      args: [...argv],
      options: {
        api: { type: "string" },
        replay: { type: "string" },
        at: { type: "string" },
      },
      allowPositionals: false,
    }).values;
  } catch {
    return fail(io, 2, USAGE);
  }
  const source = makeSource(values, io);
  if (typeof source === "string") return fail(io, source === USAGE ? 2 : 1, source);
  const limiter = new RateLimiter(DEFAULT_RATE_LIMITS, io.now);
  await runGateway({ input: io.stdin, output: io.stdout, source, limiter, clock: io.now });
  return 0;
}

/** The real streams and clock. */
export const realIO = (): CliIO => ({
  stdin: process.stdin,
  stdout: process.stdout,
  stderr: process.stderr,
  now: () => Date.now() / 1000,
  readFile: (path) => readFileSync(path, "utf8"),
});
