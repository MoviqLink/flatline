import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { BundleProvider, useBundle } from "../data/BundleContext.js";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { LayerSwitches } from "./LayerSwitches.js";
import { BeaconLayersProvider, bundleFamilies, useBeaconLayers } from "./layers.js";

afterEach(cleanup);

function Shared(): ReactElement {
  const { beaconLayersOn } = useBundle();
  const { visible } = useBeaconLayers();
  return <p data-testid="shared">{`${beaconLayersOn} ${JSON.stringify(visible)}`}</p>;
}

function mount(): void {
  render(
    <BundleProvider bundle={iberiaTestBundle}>
      <BeaconLayersProvider>
        <LayerSwitches />
        <Shared />
      </BeaconLayersProvider>
    </BundleProvider>,
  );
}

describe("LayerSwitches", () => {
  it("has one switch per family of the bundle, all off at first", () => {
    mount();
    const families = bundleFamilies(iberiaTestBundle);
    expect(families.length).toBeGreaterThan(1);
    const switches = screen.getAllByRole("switch");
    expect(switches.length).toBe(families.length);
    for (const s of switches) expect(s).toHaveAttribute("aria-checked", "false");
  });

  it("is reached by Tab and toggled by Space, one family at a time", async () => {
    mount();
    const user = userEvent.setup();
    const switches = screen.getAllByRole("switch");
    await user.tab();
    expect(switches[0]).toHaveFocus();
    await user.keyboard(" ");
    expect(switches[0]).toHaveAttribute("aria-checked", "true");
    expect(switches[1]).toHaveAttribute("aria-checked", "false");
    await user.tab();
    expect(switches[1]).toHaveFocus();
    expect(screen.getByTestId("shared").textContent).toContain("true");
    await user.keyboard(" ");
    expect(switches[1]).toHaveAttribute("aria-checked", "true");
  });

  it("turns the shared flag off only when the last layer goes off", () => {
    mount();
    const [a, b] = screen.getAllByRole("switch") as [HTMLElement, HTMLElement];
    fireEvent.click(a);
    fireEvent.click(b);
    fireEvent.click(a);
    expect(screen.getByTestId("shared").textContent).toMatch(/^true /);
    fireEvent.click(b);
    expect(screen.getByTestId("shared").textContent).toMatch(/^false /);
  });
});
