import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { StateFile } from "@flatline/catalog-types";
import { stateWith, T } from "../../test-support/live-state.js";
import { FamilyNotes } from "./FamilyNotes.js";

vi.mock("../../router/Router.js", () => ({
  Link: ({ children, href }: { children: string; href: string }) => <a href={href}>{children}</a>,
}));

afterEach(cleanup);

function reading(): StateFile {
  const state = stateWith(["none"]);
  const probes = state.devices["ripe-atlas-probes"]!;
  const counts = probes.worldwide!;
  const positive = {
    ...counts,
    reported: { ...counts.reported, sourceId: ["awc-metar"], value: 30 },
  };
  const zero = {
    ...counts,
    reported: { ...counts.reported, sourceId: ["opensensemap"], value: 0 },
  };
  return {
    ...state,
    devices: {
      ...state.devices,
      "awc-metar": {
        ...probes,
        worldwide: positive,
        label: "Reference airport weather stations",
        note: "Raw provider methodology",
      },
      opensensemap: { ...probes, worldwide: zero, label: "openSenseMap environmental sensors" },
      extra: { ...probes, worldwide: null, byZone: {}, label: "Additional network" },
    },
    sources: {
      ...state.sources,
      "awc-metar": { lastObservationAt: T, answered: true, creditLine: "Example", note: null },
      opensensemap: { lastObservationAt: T, answered: true, creditLine: "Example", note: null },
    },
  };
}

function status(id: string) {
  return document.querySelector('[data-family="' + id + '"] .family-network-status');
}

it("shows networks with a reading, including valid zero counts", () => {
  render(<FamilyNotes state={reading()} freshness="fresh" />);
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(screen.queryByText("Additional network")).not.toBeInTheDocument();
  expect(status("awc-metar")).toHaveTextContent("Live");
  expect(status("awc-metar")).toHaveAttribute("data-status", "live");
  expect(screen.getByText("Weather reports from public reference airports.")).toBeVisible();
  expect(screen.queryByText("Raw provider methodology")).toBeNull();
  expect(status("opensensemap")).toHaveTextContent("No recent signals");
  expect(status("citizen-sensors")).toBeNull();
  expect(status("extra")).toBeNull();
  expect(screen.getByRole("link", { name: /replay of the Iberian blackout/ })).toHaveAttribute(
    "href",
    "/history/iberia",
  );
});

it("omits stale and unanswered readings", () => {
  const state = reading();
  const sources = {
    ...state.sources,
    "awc-metar": { ...state.sources["awc-metar"]!, answered: false },
  };
  const view = render(<FamilyNotes state={{ ...state, sources }} freshness="fresh" />);
  expect(status("awc-metar")).toBeNull();
  view.rerender(<FamilyNotes state={state} freshness="stale" />);
  expect(screen.queryByRole("heading", { name: "Main device networks" })).toBeNull();
  expect(document.querySelector('[data-live="true"]')).toBeNull();
});
