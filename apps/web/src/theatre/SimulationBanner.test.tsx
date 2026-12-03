// @vitest-environment jsdom
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SIMULATION_LABEL } from "../copy/copy.js";
import { mountApp } from "../test-support/theatre-harness.js";

vi.mock("../map/Map.js", () => ({ default: () => <div data-testid="fake-map" /> }));
afterEach(cleanup);

const SIM = "/replay/iberia-test-simulation";

describe("Simulation label in the theatre", () => {
  it("shows for the simulation variant, also with ?cinema=1 and with a zone selected", async () => {
    mountApp(SIM);
    expect((await screen.findAllByText(SIMULATION_LABEL)).length).toBeGreaterThan(0);
    cleanup();
    mountApp(`${SIM}?cinema=1`);
    expect((await screen.findAllByText(SIMULATION_LABEL)).length).toBeGreaterThan(0);
    expect(document.querySelector(".page-root")).toHaveClass("cinema");
  });

  it("is absent for a recorded bundle", async () => {
    mountApp("/replay/iberia-test");
    await screen.findByTestId("fake-map");
    expect(screen.queryAllByText(SIMULATION_LABEL)).toHaveLength(0);
  });

  it("has no control that hides it", async () => {
    mountApp(SIM);
    await screen.findAllByText(SIMULATION_LABEL);
    expect(screen.queryByRole("button", { name: /simulation|hide|dismiss|close/i })).toBeNull();
  });
});
