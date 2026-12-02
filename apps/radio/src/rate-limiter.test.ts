import { encodeWaitLine, LINE_SETTINGS } from "@flatline/compact";
import { describe, expect, it } from "vitest";
import { RateLimiter } from "./rate-limiter.ts";
import { DEFAULT_RATE_LIMITS, RADIO_SETTINGS } from "./settings.ts";

function make(overrides: Partial<typeof DEFAULT_RATE_LIMITS>) {
  let now = 0;
  const limiter = new RateLimiter({ ...DEFAULT_RATE_LIMITS, ...overrides }, () => now);
  return {
    limiter,
    at: (t: number) => {
      now = t;
    },
  };
}

describe("RateLimiter", () => {
  it("follows the hand-computed per-sender example", () => {
    const { limiter, at } = make({ perSenderMaxReplies: 2, perSenderWindowSeconds: 600 });
    at(0);
    expect(limiter.checkAndCount("A")).toEqual({ kind: "ok" });
    at(100);
    expect(limiter.checkAndCount("A")).toEqual({ kind: "ok" });
    at(200);
    // The oldest counted reply (t = 0) leaves the window at 600: 600 - 200 = 400 seconds.
    expect(limiter.checkAndCount("A")).toEqual({ kind: "sender_limited", waitSeconds: 400 });
    expect(encodeWaitLine(400)).toBe("FL1 WAIT 400S");
    at(601);
    expect(limiter.checkAndCount("A")).toEqual({ kind: "ok" });
  });

  it("keeps the wait line within the short line limit", () => {
    const worst = encodeWaitLine(RADIO_SETTINGS.perSenderWindowSeconds.value);
    expect(worst.length).toBeLessThanOrEqual(LINE_SETTINGS.shortLineMaxBytes.value);
  });

  it("limits the station and counts the rate-limit line against it", () => {
    const { limiter, at } = make({
      perSenderMaxReplies: 1,
      stationMaxReplies: 2,
      stationWindowSeconds: 600,
    });
    at(0);
    expect(limiter.checkAndCount("A")).toEqual({ kind: "ok" }); // station 1
    at(10);
    expect(limiter.checkAndCount("A").kind).toBe("sender_limited"); // wait line: station 2
    at(20);
    expect(limiter.checkAndCount("B")).toEqual({ kind: "station_limited" });
    at(601); // the reply at t = 0 has left the station window
    expect(limiter.checkAndCount("B")).toEqual({ kind: "ok" });
  });

  it("shares one anonymous bucket between lines without an address", () => {
    const { limiter } = make({ perSenderMaxReplies: 2 });
    expect(limiter.checkAndCount(null).kind).toBe("ok");
    expect(limiter.checkAndCount("").kind).toBe("ok");
    expect(limiter.checkAndCount(null).kind).toBe("sender_limited");
    expect(limiter.checkAndCount("B").kind).toBe("ok");
  });

  it("discards a bucket once its window has passed", () => {
    const { limiter, at } = make({ perSenderWindowSeconds: 600 });
    at(0);
    limiter.checkAndCount("A");
    limiter.checkAndCount("B");
    expect(limiter.heldBuckets).toBe(2);
    at(600);
    limiter.checkAndCount("C");
    expect(limiter.heldBuckets).toBe(1);
  });
});
