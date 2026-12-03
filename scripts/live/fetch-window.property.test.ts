import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BIN_SECONDS, WINDOW_BINS, liveWindow } from "./fetch-window.ts";

// Feature: live-reading, Property 1: the window is 96 bins of 300 s ending at the last bin
// **Validates: Requirements 1.1**
describe("live window", () => {
  it("is 96 bins of 300 s that end at the last multiple of 300 not after now", () => {
    fc.assert(
      fc.property(fc.double({ min: 1_000_000_000, max: 2_000_000_000, noNaN: true }), (now) => {
        const w = liveWindow(now);
        expect(w.end % BIN_SECONDS).toBe(0);
        expect(w.end).toBeLessThanOrEqual(now);
        expect(now - w.end).toBeLessThan(BIN_SECONDS);
        expect(w.end - w.start).toBe(WINDOW_BINS * BIN_SECONDS);
        expect(w.lastBin).toBe(w.end - BIN_SECONDS);
        // The reference window of an onset covers [onset - 5 h, onset + 3 h): the same 8 hours.
        expect(w.onset - 5 * 3600).toBe(w.start);
        expect(w.onset + 3 * 3600).toBe(w.end);
      }),
      { numRuns: 200 },
    );
  });
});
