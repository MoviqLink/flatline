import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TerritoryViews } from "./TerritoryViews.js";
import type { TerritoryCountry } from "./territory-types.js";

const midnight = Date.UTC(2026, 11, 1) / 1000;
const position = { latitude: 50, longitude: 10 };
const archive: TerritoryCountry = {
  cutoffAt: midnight + 900,
  sources: [],
  nodes: [
    {
      id: "fixture",
      family: "ripe-atlas-probe",
      sourceId: "ripe-atlas",
      ...position,
      locationPrecision: "published-probe",
      precisionKm: null,
      lastObservedAt: midnight + 600,
      cadenceSeconds: null,
      status: "quiet",
      observations: [
        { observedAt: midnight, timePrecision: "day", metrics: { inventoryConnected: 1 } },
        {
          observedAt: midnight + 300,
          status: "reporting",
          metrics: { atlasConnected: 1 },
          position,
        },
        {
          observedAt: midnight + 600,
          status: "quiet",
          metrics: { atlasConnected: 0 },
          position,
        },
      ],
    },
  ],
};

vi.mock("./useTerritoryArchive.js", () => ({
  useTerritoryArchive: () => ({ inventory: archive, loading: false }),
}));
vi.mock("./country-regions.js", () => ({
  useCountryRegions: () => [],
  regionAt: () => null,
}));
vi.mock("./DeviceViewport.js", () => ({
  DeviceViewport: ({ showAreas, until }: { showAreas: boolean; until: number | null }) => (
    <div data-testid="plot" data-areas={String(showAreas)} data-until={until ?? "none"} />
  ),
}));

afterEach(cleanup);

function open(compact = false) {
  return render(
    <TerritoryViews
      zone="DE"
      compact={compact}
      feature={undefined}
      bundle={null}
      referenceStations={[]}
      onReadingTime={undefined}
    />,
  );
}

describe("territory reading modes", () => {
  it("switches directly between areas, connection intervals and inventory above the map", () => {
    open();
    const plot = screen.getByTestId("plot");
    const toolbar = screen.getByRole("group", { name: "Map reading mode" });
    expect(toolbar.compareDocumentPosition(plot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const inventory = within(toolbar).getByRole("button", { name: "Probe inventory" });
    const areas = within(toolbar).getByRole("button", { name: "Aggregate areas" });
    const events = within(toolbar).getByRole("button", { name: "5-minute events" });
    expect(inventory).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Inventory snapshot · 2026-12-01 UTC")).toBeVisible();

    fireEvent.click(areas);
    expect(areas).toHaveAttribute("aria-pressed", "true");
    expect(plot).toHaveAttribute("data-areas", "true");
    expect(events).toBeEnabled();

    fireEvent.click(events);
    expect(events).toHaveAttribute("aria-pressed", "true");
    expect(plot).toHaveAttribute("data-areas", "false");
    expect(plot).toHaveAttribute("data-until", String(midnight + 900));
    fireEvent.change(screen.getByRole("combobox", { name: "Connection interval" }), {
      target: { value: String(midnight + 300) },
    });
    expect(plot).toHaveAttribute("data-until", String(midnight + 600));

    fireEvent.click(inventory);
    expect(plot).toHaveAttribute("data-until", "none");
    expect(screen.queryByRole("combobox", { name: "Connection interval" })).toBeNull();
  });

  it("keeps only the map and its legend on compact country cards", () => {
    open(true);
    expect(screen.getByTestId("plot")).toBeVisible();
    expect(screen.queryByRole("group", { name: "Map reading mode" })).toBeNull();
    expect(screen.getByRole("list", { name: "Map legend" })).toHaveTextContent(
      "Listed as connected",
    );
  });
});
