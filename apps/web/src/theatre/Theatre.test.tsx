// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BUNDLE_INVALID, NO_SUCH_REPLAY, NOT_DRAWN_NO_SHAPE } from "../copy/copy.js";
import { useBundle } from "../data/BundleContext.js";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { mountApp } from "../test-support/theatre-harness.js";

vi.mock("../map/Map.js", () => ({
  default: function FakeMap() {
    const { bundle, selectedBin, setSelectedZone } = useBundle();
    // The map's whole input: the real-time result of ES for the selected bin.
    return (
      <div data-testid="fake-map">
        <button type="button" onClick={() => setSelectedZone("PT")}>
          map click PT
        </button>
        <output data-testid="map-input">
          {JSON.stringify(bundle.results["ES"]?.[String(selectedBin)])}
        </output>
      </div>
    );
  },
}));

afterEach(cleanup);
const PATH = "/replay/iberia-test";
const rail = (): HTMLElement => screen.getByRole("navigation", { name: "Zones" });

describe("Theatre", () => {
  it("loads and validates the bundle, then lays out toolbar, map, sheet and time bar in order", async () => {
    const { container } = mountApp(PATH);
    await screen.findByTestId("fake-map");
    const parts = Array.from(container.querySelectorAll(".theatre > *")).map(
      (e) => e.className.split(" ")[0],
    );
    expect(parts).toEqual([
      "theatre-toolbar",
      "replay-overlay",
      "theatre-map",
      "theatre-sheet",
      "cinema-readout",
      "timebar",
    ]);
    expect(container.querySelector(".theatre-sheet")?.firstElementChild).toBe(rail());
    expect(container.querySelector(".right-panel")).toBeNull();
  });

  it("synchronizes device counts and grid readings with the scrubber without filling gaps", async () => {
    const first = iberiaTestBundle.bins[0]!;
    const last = iberiaTestBundle.bins.at(-1)!;
    const { container } = mountApp(PATH, {
      bundles: {
        "/replay-power/iberia-test.json": {
          eventId: "iberia-test",
          zones: {
            ES: [
              {
                metric: "demand",
                source: "ree",
                cadence: 300,
                points: [
                  [first, 1250],
                  [last, null],
                ],
              },
            ],
          },
        },
      },
    });
    const slider = await screen.findByRole("slider", { name: "Replay time" });
    fireEvent.keyDown(slider, { key: "Home" });
    expect(await screen.findByText("1,250", { selector: "strong" })).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Devices in contact" })).getByText("26", {
        selector: "strong",
      }),
    ).toBeInTheDocument();
    fireEvent.keyDown(slider, { key: "End" });
    expect(screen.getByText("No sample at this time")).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Devices in contact" })).getByText("3", {
        selector: "strong",
      }),
    ).toBeInTheDocument();
    expect(
      [...container.querySelectorAll('[data-chart="replay-cursor"]')].map((e) =>
        e.getAttribute("data-bin"),
      ),
    ).toEqual([String(last), String(last)]);
  });

  it("shows the validator's path and no map when the bundle is invalid", async () => {
    const broken = { ...iberiaTestBundle, kind: "other" };
    const { container } = mountApp(PATH, { bundles: { "/catalog/iberia-test.json": broken } });
    expect(await screen.findByText(new RegExp(`^${BUNDLE_INVALID}: .*kind`))).toBeInTheDocument();
    expect(screen.queryByTestId("fake-map")).toBeNull();
    expect(container.querySelector(".theatre")).toBeNull();
  });

  it("says there is no such replay for an absent id", async () => {
    mountApp("/replay/nope");
    expect(await screen.findByText(NO_SUCH_REPLAY)).toBeInTheDocument();
  });

  it("selects the same zone from the rail and from the map, and opens the panel", async () => {
    const user = userEvent.setup();
    const { container } = mountApp(PATH);
    await screen.findByTestId("fake-map");
    await user.click(await screen.findByRole("button", { name: /^map click PT$/ }));
    const panel = container.querySelector(".right-panel");
    expect(panel).not.toBeNull();
    expect(
      within(rail())
        .getByRole("button", { pressed: true })
        .closest("[data-zone]")
        ?.getAttribute("data-zone"),
    ).toBe("PT");
    const es = container.querySelector('[data-zone="ES"] [data-rail-button]') as HTMLElement;
    await user.click(es);
    expect(
      within(rail())
        .getByRole("button", { pressed: true })
        .closest("[data-zone]")
        ?.getAttribute("data-zone"),
    ).toBe("ES");
    expect(container.querySelector(".theatre")?.getAttribute("data-panel-open")).toBe("true");
  });

  it("marks zones without a shape in the rail once the shapes are loaded, and makes no claim before", async () => {
    const { container } = mountApp(PATH);
    expect(container.textContent).not.toContain(NOT_DRAWN_NO_SHAPE);
    await waitFor(() => expect(container.textContent).toContain(NOT_DRAWN_NO_SHAPE));
    expect(container.querySelector('[data-zone="ES"]')?.textContent).not.toContain(
      NOT_DRAWN_NO_SHAPE,
    );
  });

  it("makes no no-shape claim when the shapes cannot be read", async () => {
    const { container } = mountApp(PATH, { shapes: false });
    await screen.findByTestId("fake-map");
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.textContent).not.toContain(NOT_DRAWN_NO_SHAPE);
  });

  it("keeps the map's input unchanged when hindsight is toggled", async () => {
    const user = userEvent.setup();
    mountApp(PATH);
    await user.click(await screen.findByRole("button", { name: /^map click PT$/ }));
    const before = screen.getByTestId("map-input").textContent;
    await user.click(screen.getByRole("switch", { name: /Later estimate/ }));
    expect(screen.getByTestId("map-input").textContent).toBe(before);
  });
});
