/** The short answers hold only what the state file holds. */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { readingArb } from "../test-support.js";
import { answer } from "./short-form-kit.js";

const leaves = (x: unknown, into: Set<unknown>): Set<unknown> => {
  if (typeof x === "object" && x !== null) for (const v of Object.values(x)) leaves(v, into);
  else into.add(x);
  return into;
};

describe("short answers hold only what the file holds", () => {
  it("never a value that is not in the entry of the file (the probability is rounded to two decimals)", async () => {
    await fc.assert(
      fc.asyncProperty(readingArb, async (r) => {
        const list = await answer(r.state, "list_zones", {});
        for (const e of list["zones"] as { zone: string }[]) {
          const entry = r.state.zones[e.zone];
          expect(entry).toBeDefined();
          const allowed = leaves(entry, new Set<unknown>([e.zone]));
          for (const v of leaves(e, new Set()))
            expect(allowed.has(v) || v === (entry?.kind?.label ?? null)).toBe(true);
        }
        for (const code of Object.keys(r.state.zones)) {
          const one = await answer(r.state, "get_zone", { zone: code });
          const entry = r.state.zones[code];
          const allowed = leaves(entry, new Set<unknown>([code, entry?.kind?.label ?? null, null]));
          if (entry?.probability) allowed.add(Math.round(entry.probability.value * 100) / 100);
          const { generatedAt, stale, staleAfterSeconds, ...rest } = one;
          void generatedAt;
          void stale;
          void staleAfterSeconds;
          for (const v of leaves(rest, new Set())) expect(allowed.has(v)).toBe(true);
        }
      }),
      { numRuns: 40 },
    );
  });
});
