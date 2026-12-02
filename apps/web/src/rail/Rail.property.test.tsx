// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import * as fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { BundleProvider, useBundle } from "../data/BundleContext.js";
import { zoneName } from "../copy/zone-name.js";
import { iberiaTestBundle as base } from "../test-support/iberia-test-bundle.js";
import { Rail } from "./Rail.js";

afterEach(cleanup);

let setBin: (bin: number) => void = () => undefined;
function Probe(): null {
  setBin = useBundle().setSelectedBin;
  return null;
}

function renderRail(zones: readonly string[], bin: number): HTMLElement[] {
  cleanup();
  render(
    <BundleProvider bundle={{ ...base, zones: [...zones] }}>
      <Probe />
      <Rail />
    </BundleProvider>,
  );
  act(() => setBin(bin));
  return Array.from(document.querySelectorAll<HTMLElement>("[data-zone]"));
}

const permutation = fc
  .tuple(...base.zones.map(() => fc.double({ min: 0, max: 1, noNaN: true })))
  .map((keys) =>
    base.zones
      .map((z, i) => ({ z, k: keys[i] as number }))
      .sort((a, b) => a.k - b.k)
      .map((x) => x.z),
  );

describe("Property 6: rendered rail rows", () => {
  /** **Validates: Requirements 9.1, 9.2, 9.5, 24.2** */
  it("renders the same order for any permutation of the zones, and hatched rows show only name and text", () => {
    fc.assert(
      fc.property(fc.constantFrom(...base.bins), permutation, (bin, zones) => {
        const reference = renderRail(base.zones, bin).map((r) => r.dataset.zone);
        const shuffled = renderRail(zones, bin);
        expect(shuffled.map((r) => r.dataset.zone)).toEqual(reference);
        const hatched = shuffled.filter((r) => r.dataset.hatched === "true");
        for (const r of hatched) {
          const text = (r.textContent ?? "").trim();
          const word = text.endsWith("No witnesses here") ? "No witnesses here" : "No data";
          expect(text).toBe(`${zoneName(r.dataset.zone as string)} ${word}`);
          expect(r.querySelector("svg")).toBeNull();
        }
        const first = shuffled.findIndex((r) => r.dataset.hatched === "true");
        if (first >= 0)
          expect(shuffled.slice(first).every((r) => r.dataset.hatched === "true")).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
