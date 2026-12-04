// Property: any subset of grid zones without a reference renders the words once each, with no bar.
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountAt, stateWith, T } from "../../test-support/live-state.js";
import { MIX_ROWS, rowsOf } from "./mix-rows.js";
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
          for (const [i, code] of codes.entries()) {
            const { container, unmount } = mountAt(`/grid/${code}`, state);
            await waitFor(() =>
              expect(container.querySelector('[data-block="power"]')).not.toBeNull(),
            );
            const power = container.querySelector('[data-block="power"]')!;
            expect(power.textContent?.includes(NO_REFERENCE)).toBe(flags[i]);
            expect(power.querySelectorAll(".bar")).toHaveLength(flags[i] ? 0 : 1);
            expect(power.textContent).not.toMatch(/none yet|no ratio/);
            unmount();
          }
        })
        .afterEach(() => cleanup()),
      { numRuns: 8 },
    );
  });
});

describe("the rows of a generation mix", () => {
  it("hold every megawatt that is generated, the largest source first, as parts that add to one", () => {
    fc.assert(
      fc.property(
        fc.array(fc.oneof(fc.double({ min: -500, max: 40_000, noNaN: true }), fc.constant(0)), {
          maxLength: 20,
        }),
        (megawatts) => {
          const sum = megawatts.reduce((s, v) => s + Math.max(0, v), 0);
          const power = (value: number) => ({ ...fact(value, ""), unit: "megawatts" as const });
          const sources = megawatts.map((v, i) => ({ name: `s${i}`, power: power(v) }));
          const rows = rowsOf({ sources, total: power(sum) });
          const on = megawatts.filter((v) => v > 0).sort((x, y) => y - x);
          const one = Math.min(on.length, on.length > MIX_ROWS + 1 ? MIX_ROWS : on.length);
          expect(rows.slice(0, one).map((r) => r.megawatts)).toEqual(on.slice(0, one));
          expect(rows.length).toBe(on.length > one ? one + 1 : one);
          expect(rows.length).toBeLessThanOrEqual(MIX_ROWS + 1);
          expect(rows.reduce((s, r) => s + r.megawatts, 0)).toBeCloseTo(sum, 6);
          if (rows.length > 0) expect(rows.reduce((s, r) => s + r.share, 0)).toBeCloseTo(1, 9);
          for (const r of rows) expect(r.megawatts).toBeGreaterThan(0);
        },
      ),
      { numRuns: 200 },
    );
  });
});

it("renders independent electricity on /grid when no demand was observed", async () => {
  const state = stateWith(["none"]);
  const zone = Object.keys(state.grid)[0] as string;
  const power = { ...fact(15000, "megawatts"), sourceId: ["energy-charts"] };
  (state.grid as Record<string, unknown>)[zone] = {
    operatorFeed: false,
    note: "No demand",
    generation: { sources: [{ name: "Wind", power }], total: power },
    details: {
      demand: { ...power, value: 16000, observedAt: T - 72 * 60 },
      exchange: { ...power, value: -900, observedAt: T - 600 },
      carbon: { ...power, unit: "megawatts", value: 222 },
    },
  };
  const { container } = mountAt(`/grid/${zone}`, state);
  expect(await screen.findByText("16,000 MW")).toBeTruthy();
  expect(container.querySelector('[data-power="time"] time')?.textContent).toBe(
    "Latest reading: 08:48 UTC",
  );
  expect(container.querySelector('[data-block="power"]')?.getAttribute("data-feed")).toBe("none");
  fireEvent.click(await screen.findByText("More electricity figures"));
  expect(screen.getByText("Net commercial exchange")).toBeTruthy();
  expect(screen.getByText("-900 MW")).toBeTruthy();
  expect(screen.getByText(/More electricity exported than imported/)).toBeVisible();
  expect(screen.queryByText("Estimated emissions from generation")).toBeNull();
});

it("shows measured zero generation with its timestamp rather than a missing-figure message", async () => {
  const state = stateWith(["none"]);
  const zone = Object.keys(state.grid)[0] as string;
  const power = { ...fact(0, "megawatts"), sourceId: ["energy-charts"] };
  Object.assign(state.grid, {
    [zone]: {
      operatorFeed: false,
      note: "No demand",
      generation: { sources: [{ name: "Wind", power }], total: power },
    },
  });
  const { container } = mountAt(`/grid/${zone}`, state);
  expect(await screen.findByText("0 MW", { selector: ".flow-power-amount" })).toBeVisible();
  expect(container.querySelector('[data-mix="time"] time')?.textContent).toBe(
    "Latest reading: 09:55 UTC",
  );
  expect(container.querySelector('[data-mix="time"]')).not.toHaveTextContent("energy-charts.info");
  expect(container.querySelector('[data-mix="listed"] .stacked-bar')).toBeNull();
});
