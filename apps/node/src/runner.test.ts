import type { SentinelReport } from "@flatline/compact";
import { describe, expect, it } from "vitest";
import type { DeliveryClient, SendResult } from "./delivery.ts";
import { outcomeOf } from "./delivery.ts";
import type { QueuedReport } from "./program.ts";
import { ReportQueue } from "./queue.ts";
import { Runner } from "./runner.ts";
import { NODE_SETTINGS } from "./settings.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const entry = (t: number): QueuedReport => ({
  kind: "change",
  report: { charging: false, t, id: ID, zone: "ES" },
});

/** A fake receiver: answers from a script, then with `fallback`, and records every body. */
function fake(script: SendResult[], fallback: SendResult = { status: 200 }) {
  const sent: SentinelReport[] = [];
  const client: DeliveryClient = {
    send: (r) => {
      sent.push(r);
      return Promise.resolve(script.shift() ?? fallback);
    },
  };
  return { client, sent };
}

function build(script: SendResult[], fallback?: SendResult) {
  let text = "";
  const queue = ReportQueue.load(
    { read: () => text, replace: (t) => (text = t) },
    200,
    () => undefined,
  );
  const { client, sent } = fake(script, fallback);
  const runner = new Runner({ queue, client });
  return { queue, runner, sent, file: () => text };
}

const backoff = NODE_SETTINGS.retryBackoffSeconds.value;

describe("delivery outcomes", () => {
  it.each([
    [{ status: 200 }, "delivered"],
    [{ status: 204 }, "delivered"],
    [{ status: 400 }, "drop"],
    [{ status: 499 }, "drop"],
    [{ status: 500 }, "keep"],
    [{ status: 503 }, "keep"],
    [{ networkError: true as const }, "keep"],
  ])("maps %j to %s", (result, outcome) => {
    expect(outcomeOf(result)).toBe(outcome);
  });
});

describe("runner end to end with a fake receiver", () => {
  it("delivers at once when the link is up and leaves nothing queued", async () => {
    const r = build([]);
    await r.runner.submit([entry(100)], 100);
    expect(r.sent).toEqual([entry(100).report]);
    expect(r.queue.size).toBe(0);
    expect(r.file()).toBe("");
  });

  it("keeps reports on a network error and a 503, then sends them oldest first with original times", async () => {
    const r = build([{ networkError: true }, { status: 503 }]);
    await r.runner.submit([entry(100)], 100);
    await r.runner.submit([entry(200)], 200 + backoff);
    expect(r.queue.entries().map((e) => e.report.t)).toEqual([100, 200]);
    r.sent.length = 0;
    await r.runner.submit([entry(300)], 300 + 2 * backoff);
    expect(r.sent.map((s) => s.t)).toEqual([100, 200, 300]);
    expect(r.queue.size).toBe(0);
  });

  it("does not try again before the backoff has passed", async () => {
    const r = build([{ networkError: true }]);
    await r.runner.submit([entry(100)], 100);
    await r.runner.submit([], 100 + backoff - 1);
    expect(r.sent).toHaveLength(1);
    await r.runner.submit([], 100 + backoff);
    expect(r.sent).toHaveLength(2);
    expect(r.queue.size).toBe(0);
  });

  it("resends the same id and t on a retry", async () => {
    const r = build([{ status: 500 }]);
    await r.runner.submit([entry(100)], 100);
    await r.runner.submit([], 100 + backoff);
    expect(r.sent).toHaveLength(2);
    expect(r.sent[1]).toEqual(r.sent[0]);
  });

  it("drops a report refused with 4xx, counts it and goes on with the next", async () => {
    const r = build([{ status: 422 }]);
    await r.runner.submit([entry(100), entry(200)], 100);
    expect(r.runner.rejected).toBe(1);
    expect(r.sent.map((s) => s.t)).toEqual([100, 200]);
    expect(r.queue.size).toBe(0);
  });

  it("makes one last pass at the end and leaves the rest queued", async () => {
    const r = build([], { networkError: true });
    await r.runner.submit([entry(100)], 100);
    r.sent.length = 0;
    await r.runner.finish(101);
    expect(r.sent).toHaveLength(1);
    expect(r.queue.size).toBe(1);
  });
});
