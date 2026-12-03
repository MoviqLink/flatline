import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAX_ZONES, readWatchList } from "./watch-list.ts";

const code = fc.stringMatching(/^[A-Z]{2}$/);

// Feature: live-reading, Property 2: the watch list size gate
// **Validates: Requirements 1.4, 1.5**
describe("watch list", () => {
  it("is used as is up to 30 zones and refused above, naming the limit", () => {
    fc.assert(
      fc.property(fc.uniqueArray(code, { minLength: 0, maxLength: 60 }), (zones) => {
        const r = readWatchList(zones);
        if (zones.length <= MAX_ZONES) {
          expect(r).toEqual({ ok: true, value: [...zones].sort() });
        } else {
          expect(r.ok).toBe(false);
          if (!r.ok) expect(r.error).toContain("30");
        }
      }),
      { numRuns: 150 },
    );
  });

  it("refuses anything that is not a list of country codes", () => {
    expect(readWatchList("ES").ok).toBe(false);
    expect(readWatchList(["es"]).ok).toBe(false);
    expect(readWatchList([1]).ok).toBe(false);
  });

  it("the committed list is valid and holds the catalogue's countries", async () => {
    const raw: unknown = JSON.parse(
      (await import("node:fs")).readFileSync(new URL("./zones.json", import.meta.url), "utf8"),
    );
    const r = readWatchList(raw);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual(expect.arrayContaining(["ES", "PT", "DE", "CL"]));
  });
});
