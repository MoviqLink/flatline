/** Gateway behaviour with a fake source: unreachable, cached answers and the station limit. */
import { PassThrough } from "node:stream";
import type { Lookup } from "@flatline/compact";
import { describe, expect, it } from "vitest";
import { applyLimits, chooseLines } from "./gateway-reply.ts";
import { runGateway } from "./gateway.ts";
import { RateLimiter } from "./rate-limiter.ts";
import { DEFAULT_RATE_LIMITS, RADIO_SETTINGS } from "./settings.ts";
import type { SourceClient, SourceState } from "./source-client.ts";
import { makeBundle } from "./test-support/bundle.ts";
import { ReplaySource } from "./replay-source.ts";

class Flaky implements SourceClient {
  up = true;
  private readonly inner = new ReplaySource(makeBundle(), () => 1_745_837_100);
  async lookupFor(): Promise<Lookup> {
    return this.up
      ? this.inner.lookupFor()
      : { resultFor: () => null, openZones: () => [], creditLinesFor: () => [] };
  }
  unreachable(): SourceState {
    return this.up ? { reachable: true } : { reachable: false, lastAnswerAgeSeconds: null };
  }
}

async function run(
  source: SourceClient,
  lines: string[],
  clock: () => number,
  limits = DEFAULT_RATE_LIMITS,
) {
  const input = new PassThrough();
  const output = new PassThrough();
  const chunks: Buffer[] = [];
  output.on("data", (c: Buffer) => chunks.push(c));
  input.end(lines.map((l) => `${l}\n`).join(""));
  await runGateway({ input, output, source, limiter: new RateLimiter(limits, clock), clock });
  return Buffer.concat(chunks).toString().split("\n").slice(0, -1);
}

describe("unreachable source", () => {
  it("states NOCACHE and no figure when it never answered", async () => {
    const source = new Flaky();
    source.up = false;
    const out = await run(source, ["ES"], () => 0);
    expect(out).toEqual(["FL1 UNREACHABLE NOCACHE"]);
  });

  it("repeats a fresh cached answer with its age first", async () => {
    const source = new Flaky();
    let now = 0;
    let calls = 0;
    const toggling: SourceClient = {
      lookupFor: () => {
        calls += 1;
        now = calls === 1 ? 0 : 720;
        source.up = calls === 1;
        return source.lookupFor();
      },
      unreachable: () => source.unreachable(),
    };
    const out = await run(toggling, ["ES", "ES"], () => now);
    expect(out[0]).toMatch(/^FL1\.REC ES /);
    expect(out[1]).toBe(`AGE=12M ${out[0]}`);
  });
});

describe("reply decisions", () => {
  const max = RADIO_SETTINGS.maxCachedAnswerSeconds.value;
  const base = { answer: null, lastAnswerAgeSeconds: null, maxCachedAnswerSeconds: max };

  it("gives only the age for a cached answer older than the maximum", () => {
    const cached = { lines: ["FL1 ES ..."], ageSeconds: max + 60 };
    expect(chooseLines({ ...base, cached })).toEqual([`FL1 UNREACHABLE AGE=${max / 60 + 1}M`]);
  });

  it("counts the wait line and then the empty line against the station", () => {
    const limiter = new RateLimiter(
      { ...DEFAULT_RATE_LIMITS, perSenderMaxReplies: 1, stationMaxReplies: 2 },
      () => 0,
    );
    expect(applyLimits(["a", "b"], "s", limiter)).toEqual(["a", "FL1 WAIT 600S"]);
    expect(applyLimits(["c"], "t", limiter)).toEqual([""]);
  });
});
