// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import fc from "fast-check";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { Zone } from "@flatline/catalog-types";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { BundleProvider, useBundle, type BundleValue } from "./BundleContext.js";

afterEach(cleanup);

/** Two consumers of one provider: the Map's handler and the Rail's handler, plus the panel's view. */
function mount(zones: readonly Zone[]): {
  map: () => BundleValue;
  rail: () => BundleValue;
  panel: () => BundleValue;
} {
  const seen: Record<"map" | "rail" | "panel", BundleValue | null> = {
    map: null,
    rail: null,
    panel: null,
  };
  const consumer = (name: "map" | "rail" | "panel") =>
    function Consumer(): ReactElement {
      seen[name] = useBundle();
      return <span />;
    };
  const Map = consumer("map");
  const Rail = consumer("rail");
  const Panel = consumer("panel");
  render(
    <BundleProvider bundle={{ ...iberiaTestBundle, zones: [...zones] }}>
      <Map />
      <Rail />
      <Panel />
    </BundleProvider>,
  );
  const get = (name: "map" | "rail" | "panel") => (): BundleValue => {
    const v = seen[name];
    if (v === null) throw new Error("not rendered");
    return v;
  };
  return { map: get("map"), rail: get("rail"), panel: get("panel") };
}

const zoneList = fc.uniqueArray(fc.stringMatching(/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/), {
  minLength: 1,
  maxLength: 12,
});

describe("Property 3: selecting a zone on the Map or in the Rail selects the same zone in both", () => {
  /** **Validates: Requirements 7.12** */
  it("gives the same selectedZone through either handler and opens the panel", () => {
    fc.assert(
      fc.property(zoneList, fc.nat(), fc.boolean(), (zones, pick, viaMap) => {
        cleanup();
        const zone = zones[pick % zones.length] as Zone;
        const ctx = mount(zones);
        expect(ctx.panel().selectedZone).toBeNull();
        act(() => (viaMap ? ctx.map() : ctx.rail()).setSelectedZone(zone));
        for (const v of [ctx.map(), ctx.rail(), ctx.panel()]) {
          expect(v.selectedZone).toBe(zone);
          expect(v.selectedZone !== null).toBe(true);
        }
        act(() => (viaMap ? ctx.rail() : ctx.map()).setSelectedZone(null));
        expect(ctx.panel().selectedZone).toBeNull();
      }),
      { numRuns: 100 },
    );
  });

  it("selecting a zone through the Rail after the Map leaves the Rail's zone selected everywhere", () => {
    const ctx = mount(["ES", "PT"] as unknown as Zone[]);
    act(() => ctx.map().setSelectedZone("ES" as Zone));
    act(() => ctx.rail().setSelectedZone("PT" as Zone));
    expect(ctx.map().selectedZone).toBe("PT");
  });
});
