import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { SimulationBanner, SimulationProvider } from "../shell/simulation.js";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { iberiaTestBundleSimulation } from "../test-support/iberia-test-bundle.simulation.js";
import { BundleProvider, useBundle, type BundleValue } from "./BundleContext.js";

afterEach(cleanup);

function renderWith(bundle = iberiaTestBundle): { current: () => BundleValue } {
  let latest: BundleValue | null = null;
  function Probe(): ReactElement {
    latest = useBundle();
    return <p>probe</p>;
  }
  render(
    <SimulationProvider>
      <SimulationBanner />
      <BundleProvider bundle={bundle}>
        <Probe />
      </BundleProvider>
    </SimulationProvider>,
  );
  return {
    current: () => {
      if (latest === null) throw new Error("not rendered");
      return latest;
    },
  };
}

describe("BundleContext", () => {
  it("starts at the first bin with no zone selected and every toggle off", () => {
    const v = renderWith().current();
    expect(v.selectedBin).toBe(iberiaTestBundle.bins[0]);
    expect(v.selectedZone).toBeNull();
    expect(v.beaconLayersOn).toBe(false);
    expect(v.hindsightOn).toBe(false);
  });

  it("keeps the selected zone when the bin changes", () => {
    const ctx = renderWith();
    const zone = iberiaTestBundle.zones[0];
    const bin = iberiaTestBundle.bins[3];
    if (zone === undefined || bin === undefined) throw new Error("test bundle too small");
    act(() => ctx.current().setSelectedZone(zone));
    act(() => ctx.current().setSelectedBin(bin));
    expect(ctx.current().selectedZone).toBe(zone);
    expect(ctx.current().selectedBin).toBe(bin);
  });

  it("toggling hindsight leaves the real-time read unchanged", () => {
    const ctx = renderWith();
    const zone = iberiaTestBundle.zones[0];
    if (zone === undefined) throw new Error("no zone");
    const before = ctx.current().bundle.results[zone];
    act(() => ctx.current().setHindsight(true));
    expect(ctx.current().hindsightOn).toBe(true);
    expect(ctx.current().bundle.results[zone]).toBe(before);
    act(() => ctx.current().setBeaconLayer(true));
    expect(ctx.current().beaconLayersOn).toBe(true);
  });

  it("sets data-reduced-motion on the html element", () => {
    renderWith();
    expect(document.documentElement.getAttribute("data-reduced-motion")).toMatch(/^(true|false)$/);
  });

  it("shows the simulation label only while a simulation bundle is loaded", () => {
    cleanup();
    renderWith();
    expect(screen.queryByRole("status")).toBeNull();
    cleanup();
    renderWith(iberiaTestBundleSimulation);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
