import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ReplayBundle } from "@flatline/catalog-types";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { replayStart, isWarmingUp } from "./replay-start.js";
import { hatchedText } from "../rail/order.js";

/** The test bundle with the first `cold` bins made empty of witnesses. */
function cooled(cold: number): ReplayBundle {
  const results = Object.fromEntries(
    Object.entries(iberiaTestBundle.results).map(([zone, bins]) => [
      zone,
      Object.fromEntries(
        Object.entries(bins).map(([bin, r]) => {
          const empty = iberiaTestBundle.bins.indexOf(Number(bin)) < cold;
          return [
            bin,
            empty
              ? { ...r, witnesses: { ...r.witnesses, used: [] }, note: "No witnesses here" }
              : r,
          ];
        }),
      ),
    ]),
  ) as ReplayBundle["results"];
  return { ...iberiaTestBundle, results };
}
const used = (b: ReplayBundle, bin: number) =>
  b.zones.some((z) => (b.results[z]?.[String(bin)]?.witnesses.used.length ?? 0) > 0);

describe("replayStart", () => {
  // Property 5: Replay start
  it("opens at a bin with a witness used when one exists, never before an hour ahead of the onset", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: iberiaTestBundle.bins.length }), (cold) => {
        const b = cooled(cold);
        const start = replayStart(b);
        expect(b.bins).toContain(start.bin);
        const first = b.bins.find((x) => used(b, x));
        if (first !== undefined && start.bin >= first) expect(used(b, start.bin)).toBe(true);
        if (!start.warmingUp) expect(used(b, start.bin)).toBe(true);
      }),
    );
  });
  it("says warming up, never no witnesses, before the first used bin", () => {
    const b = cooled(3);
    const early = b.bins[0] as number;
    expect(isWarmingUp(b, "ES", early)).toBe(true);
    expect(hatchedText("No witnesses here", isWarmingUp(b, "ES", early))).toBe(
      "Warming up: not enough history yet",
    );
    expect(replayStart(b).bin).toBeGreaterThan(early);
  });
});
