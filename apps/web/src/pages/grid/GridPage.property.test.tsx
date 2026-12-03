// Property: any subset of grid zones without a reference renders the words once each, with no bar.
import { act, cleanup, waitFor } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountAt, stateWith, T } from "../../test-support/live-state.js";
import { NO_REFERENCE } from "./GridPage.js";

vi.mock("../../map/Map.js", () => ({ default: () => <div data-testid="fake-map" /> }));
afterEach(cleanup);

const fact = (value: number, unit: string) => ({
  value,
  unit,
  sourceId: ["ree"],
  observedAt: T - 300,
  retrievedAt: T,
  certainty: "official" as const,
});

describe("/grid with zones that have no reference", () => {
  it("shows NO_REFERENCE once per such zone and no ratio bar for it", async () => {
    await fc.assert(
      fc
        .asyncProperty(fc.array(fc.boolean(), { minLength: 1, maxLength: 6 }), async (flags) => {
          const state = stateWith(flags.map(() => "none" as const));
          const codes = Object.keys(state.grid);
          codes.forEach((code, i) => {
            (state.grid as Record<string, unknown>)[code] = {
              operatorFeed: true,
              family: "grid",
              demand: fact(20000, "MW"),
              reference: flags[i] ? null : fact(25000, "MW"),
              baseline: null,
              ratio: flags[i] ? null : fact(0.8 + i / 100, "ratio"),
              series: [{ t: T - 600, value: 21000 }],
            };
          });
          const { container, unmount } = mountAt("/grid", state);
          await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
          const want = flags.filter(Boolean).length;
          await waitFor(() =>
            expect(container.querySelectorAll("article.card").length).toBe(codes.length),
          );
          const text = container.textContent ?? "";
          expect(text.split(NO_REFERENCE).length - 1).toBe(want);
          expect(container.querySelectorAll(".bar").length).toBe(codes.length - want);
          expect(text).not.toMatch(/none yet|no ratio/);
          unmount();
        })
        .afterEach(() => cleanup()),
      { numRuns: 8 },
    );
  });
});
