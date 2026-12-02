// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SourcesList } from "../pages/SourcesPage.js";
import { TERMS_NOT_ON_RECORD } from "../copy/copy.js";
import type { SourcesFile, WitnessEntryView } from "./types.js";

afterEach(cleanup);

const text = fc.stringMatching(/^[A-Za-z]{1,12}$/);
const entryArb = fc.record({
  id: text,
  creditLine: fc.option(fc.oneof(fc.constant(""), text), { nil: undefined }),
  storable: fc.boolean(),
  /** null: the id is absent from sources.json. */
  terms: fc.oneof(fc.constant(null), fc.constant(""), text),
});

describe("SourcesList row fallback", () => {
  // Feature: observatory-map, Property 11: Every registry-like entry produces exactly one row, with a fallback for missing terms
  it("renders one row per entry and the fallback exactly when credit line or terms is missing", () => {
    // **Validates: Requirements 19.1, 19.5**
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 12 }), (gen) => {
        const entries: WitnessEntryView[] = gen.map((g) => ({
          id: g.id,
          creditLine: g.creditLine,
          storable: g.storable,
        }));
        const sources: SourcesFile = {
          witnesses: gen.flatMap((g) =>
            g.terms === null ? [] : [{ id: g.id, name: "", terms: g.terms, ownerUrl: "" }],
          ),
        };
        const { container, unmount } = render(<SourcesList entries={entries} sources={sources} />);
        const rows = container.querySelectorAll("li[data-witness]");
        expect(rows).toHaveLength(entries.length);
        // Duplicate ids share one sources.json entry, the last one with that id.
        const lastTerms = new Map<string, string | null>();
        for (const g of gen) lastTerms.set(g.id, g.terms);
        gen.forEach((g, i) => {
          const row = rows[i]!;
          const terms = lastTerms.get(g.id) ?? null;
          const lacks = !g.creditLine || !terms;
          expect(row.textContent?.includes(TERMS_NOT_ON_RECORD)).toBe(lacks);
        });
        unmount();
      }),
      { numRuns: 100 },
    );
  });
});
