// @vitest-environment jsdom
import { cleanup, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SIMULATION_LABEL } from "../copy/copy.js";
import { PAGE_TEXT } from "../copy/pages.js";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { mountApp } from "../test-support/theatre-harness.js";

vi.mock("../map/Map.js", () => ({ default: () => <div data-testid="fake-map" /> }));
afterEach(cleanup);

const css = (f: string): string => readFileSync(new URL(f, import.meta.url), "utf8");

describe("theatre parts", () => {
  it("names the families and keeps the id in data-family", async () => {
    const counts = iberiaTestBundle.familyCounts;
    const bins = Object.keys(counts);
    const any = counts[bins[0] as string] as Record<string, unknown>;
    const served = {
      ...iberiaTestBundle,
      familyCounts: Object.fromEntries(
        bins.map((b) => [b, { ...counts[b], "ripe-atlas-probes": any["radio"] }]),
      ),
    };
    const { container } = mountApp("/replay/iberia-test", {
      bundles: { "/catalog/iberia-test.json": served },
    });
    await screen.findByTestId("fake-map");
    const bar = container.querySelector(".family-counter-bar") as HTMLElement;
    expect(within(bar).getByText("Internet probes")).toBeInTheDocument();
    expect(bar.querySelector("[data-family=ripe-atlas-probes]")).not.toBeNull();
    expect(bar.textContent).not.toMatch(/ripe-atlas/i);
    expect(container.querySelector(".layer-switch")?.className).toContain("chip");
  });

  it("shows the simulation label in the overlay of a simulation and the opening line otherwise", async () => {
    const { container } = mountApp("/replay/iberia-test-simulation");
    await screen.findByTestId("fake-map");
    const overlay = container.querySelector(".replay-overlay") as HTMLElement;
    expect(overlay.textContent).toContain(SIMULATION_LABEL);
    expect(overlay.textContent).not.toContain("A past event");
    expect(container.querySelector(".theatre")?.getAttribute("data-kind")).toBe("simulation");
    cleanup();
    const again = mountApp("/replay/iberia-test");
    await screen.findByTestId("fake-map");
    const real = again.container.querySelector(".replay-overlay") as HTMLElement;
    expect(real.textContent).toContain(PAGE_TEXT.replay.opening);
    expect(real.textContent).not.toContain(SIMULATION_LABEL);
    expect(again.container.querySelector(".timebar-play")?.className).toContain("button");
  });
});

describe("theatre CSS", () => {
  it("has a solid overlay that takes pointer events and a desktop grid with a height", () => {
    const theatre = css("./theatre.css");
    const overlay = /\.replay-overlay\s*\{([^}]*)\}/.exec(theatre)?.[1] ?? "";
    expect(overlay).not.toContain("pointer-events: none");
    expect(overlay).toContain("background: var(--night)");
    const grid = /\.theatre\s*\{([^}]*)\}/.exec(theatre)?.[1] ?? "";
    expect(grid).toMatch(/\bheight:\s*calc\(100vh - 64px\)/);
    expect(theatre).not.toMatch(/\.replay-overlay[^{]*\{[^}]*pointer-events:\s*none/);
  });
});
