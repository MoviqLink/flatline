// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import fc from "fast-check";
import type { ReactElement } from "react";
import { afterEach, describe, it } from "vitest";
import type { Fact, ReplayBundle } from "@flatline/catalog-types";
import { BundleProvider, useBundle } from "../data/BundleContext.js";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { FamilyCounterBar } from "./FamilyCounterBar.js";
import { LayerSwitches } from "./LayerSwitches.js";
import { BeaconLayersProvider } from "./layers.js";

afterEach(cleanup);

const BIN = iberiaTestBundle.bins[3] as number;
const FAMILIES = ["radio", "citizen-sensors", "probes", "grid", "routing"] as const;

type Counts = Record<string, { expected: Fact | null; silent: Fact | null }>;

const factArb: fc.Arbitrary<Fact | null> = fc.option(
  fc.integer({ min: 0, max: 5_000_000 }).map((value): Fact => ({
    value,
    unit: "count",
    sourceId: ["wspr"],
    observedAt: BIN,
    retrievedAt: BIN + 60,
    certainty: "measured",
  })),
  { nil: null },
);

const countsArb: fc.Arbitrary<Counts> = fc
  .uniqueArray(fc.constantFrom(...FAMILIES), { minLength: 1, maxLength: FAMILIES.length })
  .chain((families) =>
    fc
      .tuple(...families.map(() => fc.record({ expected: factArb, silent: factArb })))
      .map((rows) => Object.fromEntries(families.map((f, i) => [f, rows[i]]))),
  ) as fc.Arbitrary<Counts>;

function Pick(): ReactElement {
  const { setSelectedBin } = useBundle();
  return <button onClick={() => setSelectedBin(BIN)}>pick</button>;
}

function mount(counts: Counts): void {
  const bundle: ReplayBundle = {
    ...iberiaTestBundle,
    familyCounts: { ...iberiaTestBundle.familyCounts, [String(BIN)]: counts },
  };
  render(
    <BundleProvider bundle={bundle}>
      <BeaconLayersProvider>
        <Pick />
        <FamilyCounterBar />
        <LayerSwitches />
      </BeaconLayersProvider>
    </BundleProvider>,
  );
  fireEvent.click(screen.getByText("pick"));
}

function shown(family: string, part: string): string | null {
  const el = document.querySelector(
    `[data-family="${family}"] [data-part="${part}"] .figure-value`,
  );
  return el === null ? null : (el.textContent ?? "");
}

/**
 * **Property 5: Family counters are independent of which beacon layers are visible**
 * **Validates: Requirements 8.6, 8.7, 8.8**
 */
describe("FamilyCounterBar property", () => {
  it("shows exactly the stored Facts, whatever layers are toggled", () => {
    fc.assert(
      fc.property(
        countsArb,
        fc.array(fc.nat({ max: FAMILIES.length * 2 }), { maxLength: 8 }),
        (counts, clicks) => {
          cleanup();
          mount(counts);
          const check = (): void => {
            for (const family of Object.keys(counts)) {
              for (const part of ["expected", "silent"] as const) {
                const fact = counts[family]?.[part] ?? null;
                const got = shown(family, part);
                if (got !== (fact === null ? null : fact.value.toLocaleString("en-US"))) {
                  throw new Error(
                    `${family}/${part}: got ${String(got)}, stored ${String(fact?.value)}`,
                  );
                }
              }
            }
            if (document.body.textContent?.toLowerCase().includes("connected"))
              throw new Error("word connected shown");
          };
          check();
          const before = document.querySelector(".family-counter-bar")?.innerHTML;
          const switches = screen.queryAllByRole("switch");
          for (const c of clicks) {
            const sw = switches[c % Math.max(switches.length, 1)];
            if (sw !== undefined) fireEvent.click(sw);
            check();
            if (document.querySelector(".family-counter-bar")?.innerHTML !== before)
              throw new Error("counters changed");
          }
          return true;
        },
      ),
      { numRuns: 100 },
    );
  });
});
