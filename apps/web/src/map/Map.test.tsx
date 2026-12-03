// @vitest-environment jsdom
import { Component, type ReactNode } from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BundleProvider, useBundle } from "../data/BundleContext.js";
import { iberiaTestBundle as bundle } from "../test-support/iberia-test-bundle.js";
import MapView from "./Map.js";
import { FAKE_COUNTRIES, fakeCanvas, fakeMap, type FakeMap } from "./fake-map.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const okFetch = (urls: string[]) => async (url: string) => {
  urls.push(url);
  return { ok: true, json: async () => FAKE_COUNTRIES };
};

function Probe() {
  const v = useBundle();
  return (
    <>
      <output data-testid="zone">{v.selectedZone ?? "none"}</output>
      <button onClick={() => v.setSelectedBin(bundle.bins[8] as number)}>bin8</button>
    </>
  );
}

async function mount(map: FakeMap, withBundle = true, urls: string[] = []) {
  const view = (
    <MapView mapFactory={async () => map} fetchImpl={okFetch(urls)} canvasFactory={fakeCanvas} />
  );
  const out = render(
    withBundle ? (
      <BundleProvider bundle={bundle}>
        <Probe />
        {view}
      </BundleProvider>
    ) : (
      view
    ),
  );
  await waitFor(() => expect(out.container.querySelector(".map-canvas")).not.toBeNull());
  await waitFor(() => expect(map.fire).toBeDefined());
  await act(async () => {
    await Promise.resolve();
  });
  act(() => map.fire("load"));
  return out;
}

describe("Map defects of a real browser", () => {
  it("adds the hatch before the layers, again when missing, draws land and fits the view", async () => {
    const map = fakeMap();
    await mount(map);
    expect(map.images).toEqual(["stale-hatch"]);
    map.images.length = 0;
    act(() => map.fire("styleimagemissing"));
    expect(map.images).toEqual(["stale-hatch"]);
    expect(map.fits).toHaveLength(1);
    expect(map.fits[0]?.options).toMatchObject({
      maxZoom: expect.any(Number),
      padding: { top: 48, right: 48, bottom: 48, left: 48 },
    });
  });
});

describe("Map", () => {
  it("writes feature state for covered zones with a shape and leaves bare land alone", async () => {
    const map = fakeMap();
    await mount(map);
    const ids = new Set(map.states.map((s) => s.id));
    expect(ids).toEqual(new Set(["ES", "PT", "FR"])); // IT is bare land, XZ has no shape
    expect(map.states.every((s) => s.state["covered"] === true)).toBe(true);
    expect(map.images).toEqual(["stale-hatch"]);
    const before = map.states.length;
    act(() => screen.getByText("bin8").click());
    expect(map.states.length).toBe(before + 3);
  });

  it("calls the shared setSelectedZone on a click, only for covered zones", async () => {
    const map = fakeMap();
    await mount(map);
    act(() => map.fire("click", "countries-fill", { features: [{ properties: { iso2: "IT" } }] }));
    expect(screen.getByTestId("zone").textContent).toBe("none");
    act(() => map.fire("click", "countries-fill", { features: [{ properties: { iso2: "PT" } }] }));
    expect(screen.getByTestId("zone").textContent).toBe("PT");
  });

  it("picks the globe from 900 px wide and flat below, once per crossing", async () => {
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
    rect.mockReturnValue({ width: 1200 } as DOMRect);
    const map = fakeMap();
    await mount(map);
    expect(map.projections).toEqual(["globe"]);
    rect.mockReturnValue({ width: 600 } as DOMRect);
    act(() => void window.dispatchEvent(new Event("resize")));
    act(() => void window.dispatchEvent(new Event("resize")));
    expect(map.projections).toEqual(["globe", "mercator"]);
  });

  it("requests only the same-origin country file, and labels only covered zones", async () => {
    const urls: string[] = [];
    const map = fakeMap();
    const { container } = await mount(map, true, urls);
    expect(urls).toEqual(["/countries.geo.json"]);
    const names = [...container.querySelectorAll(".zone-label")].map((e) => e.textContent);
    expect(names.sort()).toEqual(["France", "Portugal", "Spain"]);
    expect(screen.getByText("Zones with no outline are not in this replay")).toBeInTheDocument();
  });

  it("draws bare land only without a bundle: no label, no state, no click handler", async () => {
    const map = fakeMap();
    const { container } = await mount(map, false);
    expect(container.querySelectorAll(".zone-label")).toHaveLength(0);
    expect(map.states).toHaveLength(0);
    expect(screen.queryByText(/no outline/)).toBeNull();
  });

  it("removes the map on unmount", async () => {
    const map = fakeMap();
    const { unmount } = await mount(map);
    unmount();
    expect(map.removed.value).toBe(true);
  });
});

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <p>boundary</p> : this.props.children;
  }
}

describe("Map failure", () => {
  it("throws to the boundary when the map cannot be created, and the rest keeps its state", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <BundleProvider bundle={bundle}>
        <Probe />
        <Boundary>
          <MapView
            mapFactory={async () => {
              throw new Error("no WebGL");
            }}
            fetchImpl={okFetch([])}
            canvasFactory={fakeCanvas}
          />
        </Boundary>
      </BundleProvider>,
    );
    await waitFor(() => expect(screen.getByText("boundary")).toBeInTheDocument());
    expect(screen.getByTestId("zone")).toBeInTheDocument();
  });
});
