import { act, cleanup, render, screen } from "@testing-library/react";
import { useEffect, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "./App.js";
import { LANGUAGE_KEY } from "./i18n/LanguageContext.js";
import { mountAt, stateWith, T } from "./test-support/live-state.js";
import { SimulationBanner, SimulationProvider, useReportSimulation } from "./shell/simulation.js";
import { SIMULATION_LABEL, PAGE_NOT_FOUND, NO_SUCH_REPLAY, MAP_UNAVAILABLE } from "./copy/copy.js";

beforeEach(() => window.history.replaceState(null, "", "/"));
afterEach(cleanup);

describe("App shell", () => {
  it("sets the cinema class on the root for ?cinema=1 only", () => {
    window.history.replaceState(null, "", "/?cinema=1");
    const { container, unmount } = render(<App />);
    expect(container.querySelector(".page-root")).toHaveClass("cinema");
    unmount();
    window.history.replaceState(null, "", "/?assemble=1");
    const again = render(<App />);
    expect(again.container.querySelector(".page-root")).not.toHaveClass("cinema");
  });

  it("shows the not-found page with a link to Inicio", () => {
    window.history.replaceState(null, "", "/nowhere");
    render(<App />);
    expect(screen.getByRole("heading", { name: PAGE_NOT_FOUND })).toBeInTheDocument();
    const hrefs = screen.getAllByRole("link").map((l) => l.getAttribute("href"));
    expect(hrefs).toContain("/");
    expect(hrefs).not.toContain("/history");
  });

  it("renders the rail before the map chunk has loaded", async () => {
    window.history.replaceState(null, "", "/replay/iberia-test");
    render(<App fetchImpl={() => new Promise<Response>(() => undefined)} />);
    expect(screen.getByRole("navigation", { name: "Zones" })).toBeInTheDocument();
    expect(screen.queryByText(MAP_UNAVAILABLE)).toBeNull();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole("navigation", { name: "Zones" })).toBeInTheDocument();
  });

  it("keeps the unknown-replay text distinct from not-found", () => {
    expect(NO_SUCH_REPLAY).not.toBe(PAGE_NOT_FOUND);
  });
});

function Reporter({ on }: { readonly on: boolean }): ReactElement | null {
  useReportSimulation(on);
  useEffect(() => undefined, []);
  return null;
}

describe("Simulation label", () => {
  it("shows while a simulation is reported, also in cinema, and clears on unmount", () => {
    window.history.replaceState(null, "", "/?cinema=1");
    const { rerender } = render(
      <SimulationProvider>
        <SimulationBanner />
        <Reporter on />
      </SimulationProvider>,
    );
    expect(screen.getByText(SIMULATION_LABEL)).toBeInTheDocument();
    rerender(
      <SimulationProvider>
        <SimulationBanner />
        <Reporter on={false} />
      </SimulationProvider>,
    );
    expect(screen.queryByText(SIMULATION_LABEL)).toBeNull();
  });

  it("is absent when nothing reports a simulation", () => {
    render(<App />);
    expect(screen.queryByText(SIMULATION_LABEL)).toBeNull();
  });
});

describe("Distributor notices", () => {
  it.each([
    ["published", 1, "1 avería no programada abierta según la distribuidora"],
    ["stale", null, "El último aviso de la distribuidora es demasiado antiguo"],
    ["unavailable", null, "No se pudo consultar la lectura actual"],
  ] as const)(
    "keeps %s in the country view and the attribution in Credits",
    async (status, count, text) => {
      const original = stateWith(["none"]);
      const state = {
        ...original,
        zones: { GB: { ...original.zones["ES"]!, name: "United Kingdom" } },
        grid: { GB: original.grid["ES"]! },
        distributorOutages: {
          GB: {
            status,
            updatedAt: T,
            datasetUrl: new URL(window.location.origin.replace(/^http:/, "https:")).href,
            openUnplanned:
              count === null
                ? null
                : {
                    value: count,
                    unit: "count" as const,
                    sourceId: ["ukpn-live-faults"],
                    observedAt: T,
                    retrievedAt: T,
                    certainty: "official" as const,
                  },
          },
        },
      };
      window.localStorage.setItem(LANGUAGE_KEY, "es");
      try {
        const country = mountAt("/grid/GB", state);
        const region = await screen.findByRole("region", { name: "Avisos de la distribuidora" });
        expect(region).toHaveTextContent(text);
        expect(region).not.toHaveTextContent("UK Power Networks, Live Faults");
        expect(region).toHaveTextContent("Datos actualizados: 2026-12-03 10:00 UTC");
        expect(document.querySelector(".country-heading .chip")).toHaveTextContent("Normal");
        expect(document.querySelector(".status-pill")).toBeNull();
        country.unmount();
        mountAt("/sources", state);
        const credit = await screen.findByText(/UK Power Networks, Live Faults/);
        expect(credit).toHaveTextContent("CC BY 4.0");
        expect(credit.querySelector("a")).toHaveAttribute(
          "href",
          state.distributorOutages.GB.datasetUrl,
        );
      } finally {
        window.localStorage.removeItem(LANGUAGE_KEY);
      }
    },
  );
});
