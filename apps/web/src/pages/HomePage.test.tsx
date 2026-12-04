import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { mountAt, stateWith } from "../test-support/live-state.js";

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
