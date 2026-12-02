/**
 * The gateway loop: one input line in, one reply block out, in order.
 *
 * It answers and never transmits on its own: stdout is written only inside the reply to an input
 * line. The sender address (the text before the first tab) goes to the rate limiter only. It is
 * not echoed, not logged and not kept beyond the limiter's window. Query text is held in memory
 * only, as the key of the cached answer used while the source is unreachable.
 */
import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";
import { answerQuery } from "@flatline/compact";
import type { Lookup } from "@flatline/compact";
import { applyLimits, chooseLines } from "./gateway-reply.ts";
import type { CachedAnswer } from "./gateway-reply.ts";
import type { RateLimiter } from "./rate-limiter.ts";
import { RADIO_SETTINGS } from "./settings.ts";
import type { SourceClient } from "./source-client.ts";

export interface GatewayOptions {
  readonly input: Readable;
  readonly output: Writable;
  readonly source: SourceClient;
  readonly limiter: RateLimiter;
  /** UTC epoch seconds. */
  readonly clock: () => number;
}

/** A lookup with no zones, used to get the not-understood line without parsing the text. */
const EMPTY: Lookup = { resultFor: () => null, openZones: () => [], creditLinesFor: () => [] };

/** Text before the first tab is the sender address, the rest is the query. */
export function splitLine(line: string): { sender: string | null; query: string } {
  const tab = line.indexOf("\t");
  if (tab < 0) return { sender: null, query: line };
  return { sender: line.slice(0, tab), query: line.slice(tab + 1) };
}

interface Stored {
  readonly lines: readonly string[];
  readonly at: number;
}

export async function runGateway(options: GatewayOptions): Promise<void> {
  const { input, output, source, limiter, clock } = options;
  const cache = new Map<string, Stored>();
  const write = (text: string): Promise<void> =>
    new Promise((resolve) => output.write(text, () => resolve()));

  const answer = async (query: string): Promise<readonly string[] | null> => {
    try {
      const lookup = await source.lookupFor();
      if (!source.unreachable().reachable) return null;
      return answerQuery(query, lookup);
    } catch {
      return null;
    }
  };

  const remember = (query: string, lines: readonly string[]): void => {
    cache.delete(query);
    cache.set(query, { lines, at: clock() });
    const oldest = cache.keys().next();
    if (cache.size > RADIO_SETTINGS.cacheMaxEntries.value && !oldest.done) {
      cache.delete(oldest.value);
    }
  };

  const reply = async (raw: string): Promise<string[]> => {
    const { sender, query } = splitLine(raw);
    if (Buffer.byteLength(raw, "utf8") > RADIO_SETTINGS.maxInputBytes.value) {
      return applyLimits(answerQuery("", EMPTY), sender, limiter);
    }
    const lines = await answer(query);
    if (lines !== null) remember(query, lines);
    const stored = cache.get(query);
    const cached: CachedAnswer | null =
      stored === undefined ? null : { lines: stored.lines, ageSeconds: clock() - stored.at };
    const state = source.unreachable();
    const chosen = chooseLines({
      answer: lines,
      cached: lines === null ? cached : null,
      lastAnswerAgeSeconds: state.reachable ? null : state.lastAnswerAgeSeconds,
      maxCachedAnswerSeconds: RADIO_SETTINGS.maxCachedAnswerSeconds.value,
    });
    return applyLimits(chosen, sender, limiter);
  };

  const rl = createInterface({ input, crlfDelay: Infinity });
  for await (const raw of rl) {
    const lines = await reply(raw);
    await write(lines.map((l) => `${l}\n`).join(""));
  }
  await write("");
}
