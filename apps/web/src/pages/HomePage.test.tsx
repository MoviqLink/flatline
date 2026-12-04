import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../App.js";
import { liveFetch, mountAt, stateWith } from "../test-support/live-state.js";

afterEach(cleanup);

describe("HomePage", () => {
  it("explains the network and updates the example as devices lose and regain contact", async () => {
    const { container } = mountAt("/", stateWith(["none"]));
    expect(
      screen.getByRole("heading", { name: "Early signals from the power grid" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "View incidents" })).toHaveAttribute(
      "href",
      "/incidencias",
    );
    expect(screen.getByRole("link", { name: /Open the night observatory/ })).toHaveAttribute(
      "href",
      "/monitor?pais=ES&vista=satelite",
    );
    const detect = screen.getByRole("button", { name: "Detect" });
    fireEvent.click(detect);
    expect(detect).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelector(".home-mesh-example")).toHaveAttribute("data-phase", "detect");
    expect(screen.getByText("18 reporting · 6 silent")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Follow recovery" }));
    expect(detect).toHaveAttribute("aria-pressed", "false");
    expect(container.querySelector(".home-mesh-example")).toHaveAttribute("data-phase", "recover");
    expect(screen.getByText("Reconnected")).toBeVisible();
    expect(screen.getByText("22 reporting · 2 silent")).toBeVisible();
    await waitFor(() => expect(container.querySelector(".home-counters")).toHaveTextContent("100"));
    expect(screen.getByRole("link", { name: "Text version" })).toHaveAttribute("href", "/lite/");
  });
});

describe("the public night observatory", () => {
  it("keeps the selected country when switching between both public territorial views", async () => {
    const { container } = mountAt("/monitor", null);
    expect(screen.getByRole("heading", { name: "Territorial monitor" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Territorial mesh" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    fireEvent.click(screen.getByRole("button", { name: "Country Spain" }));
    fireEvent.click(screen.getByRole("button", { name: "Portugal" }));
    expect(window.location.search).toBe("?pais=PT");
    fireEvent.click(screen.getByRole("link", { name: "Night observatory" }));
    expect(window.location.search).toBe("?pais=PT&vista=satelite");
    expect(screen.getByRole("button", { name: "Country Portugal" })).toBeVisible();
    expect(await screen.findByText(/reference image for Portugal/)).toBeVisible();
    expect(container.querySelector("iframe")).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Territorial mesh" }));
    expect(screen.getByRole("button", { name: "Country Portugal" })).toBeVisible();
  });

  it("uses only the public files and keeps the reference when the country has no current image", async () => {
    window.history.replaceState(null, "", "/satelite?pais=ES");
    const fallback = liveFetch(null);
    const requests: string[] = [];
    const layer = "VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance";
    const reference = { dates: ["2026-12-03", "2026-12-02", "2026-12-01"], sha256: "a".repeat(64) };
    const { container } = render(
      <App
        fetchImpl={async (path) => {
          requests.push(path);
          if (path === "/observatory/index.json")
            return Response.json({
              schemaVersion: 1,
              layer,
              method: "pixel-rgb-median",
              zones: { ES: reference, PT: reference },
            });
          if (path === "/live/satellite/index.json")
            return Response.json({
              layer,
              zones: { ES: { date: "2026-12-04", acquiredAt: null, width: 320, height: 262 } },
            });
          return fallback(path);
        }}
      />,
    );
    expect(
      await screen.findByRole("img", { name: /Latest nighttime satellite image of Spain/ }),
    ).toHaveAttribute("src", "/live/satellite/ES-2026-12-04.png");
    expect(await screen.findByRole("img", { name: /reference for Spain/ })).toHaveAttribute(
      "src",
      "/observatory/ES.png",
    );
    expect(container.querySelector("time[datetime='2026-12-04']")).toBeInTheDocument();
    expect(
      container.querySelectorAll(".night-observatory-figure")[1]?.querySelectorAll("time"),
    ).toHaveLength(3);
    expect(screen.getByText(/Clouds and moonlight/)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Country Spain" }));
    fireEvent.click(screen.getByRole("button", { name: "Portugal" }));
    expect(window.location.search).toBe("?pais=PT");
    expect(screen.getByText("The live reading has no night image for Portugal.")).toBeVisible();
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("img", { name: /reference for Portugal/ })).toHaveAttribute(
      "src",
      "/observatory/PT.png",
    );
    expect(container.querySelector("iframe")).toBeNull();
    expect(requests.some((path) => path.startsWith("/monitor"))).toBe(false);
  });
});
