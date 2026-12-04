import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { matchRoute, redirectFor } from "../router/match-route.js";
import { mountAt, stateWith } from "../test-support/live-state.js";

afterEach(cleanup);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));
const menuButton = () => screen.getByRole("button", { name: "Menu" });

describe("menu", () => {
  it("opens from the button, marks the current page, traps focus and closes with Escape", async () => {
    mountAt("/grid", null);
    await settle();
    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(menuButton());
    expect(menuButton()).toHaveAttribute("aria-expanded", "true");
    const nav = screen.getByRole("navigation", { name: "Sections" });
    const current = nav.querySelector('[aria-current="page"]');
    expect(current?.getAttribute("href")).toBe("/grid");
    const links = Array.from(nav.querySelectorAll<HTMLElement>("a"));
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/",
      "/incidencias",
      "/grid",
      "/devices",
      "/monitor",
      "/satelite",
      "/history",
      "/scoreboard",
      "/radio",
      "/agents",
      "/lite/",
    ]);
    expect(
      [...nav.querySelectorAll("ul")].map((group) => group.querySelectorAll("a").length),
    ).toEqual([4, 4, 3]);
    expect(document.activeElement).toBe(links[0]);
    const user = userEvent.setup();
    links[links.length - 1]?.focus();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close menu" }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(links[links.length - 1]);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(menuButton());
  });

  it("closes on a click outside and on a choice", async () => {
    mountAt("/", null);
    await settle();
    fireEvent.click(menuButton());
    fireEvent.click(screen.getByTestId("menu-backdrop"));
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
    fireEvent.click(menuButton());
    fireEvent.click(
      screen
        .getByRole("navigation", { name: "Sections" })
        .querySelector('a[href="/scoreboard"]') as HTMLElement,
    );
    expect(window.location.pathname).toBe("/scoreboard");
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
  });
});

describe("status pill", () => {
  const pill = () => document.querySelector(".status-pill")?.textContent;
  it.each([
    [["none", "none"], "Grid stable"],
    [["watch", "watch", "none"], "2 ON WATCH"],
    [["confirmed", "watch"], "1 CONFIRMED"],
  ] as const)("reads %j as %s", async (levels, text) => {
    mountAt("/grid", stateWith(levels));
    await waitFor(() => expect(pill()).toBe(text));
    expect(document.querySelector(".top-age")?.textContent).toMatch(/^Updated /);
  });
  it("says NOT LIVE with no reading, and shows no age", async () => {
    mountAt("/grid", null);
    await settle();
    expect(pill()).toBe("NOT LIVE");
    expect(document.querySelector(".top-age")).toBeNull();
  });
  it("says READING STALE for an old reading", async () => {
    const old = stateWith(["confirmed"]);
    const s = { ...old, reading: { ...old.reading, generatedAt: "2020-01-01T00:00:00Z" } };
    mountAt("/grid", s);
    await waitFor(() => expect(pill()).toBe("Update pending"));
  });
});

describe("old addresses", () => {
  // Property 13: Old addresses
  it("lead /replay and /replay/<id> to /history", async () => {
    expect(redirectFor("/replay")).toBe("/history");
    expect(redirectFor("/replay/iberia")).toBe("/history/iberia");
    expect(redirectFor("/history")).toBeNull();
    expect(matchRoute("/replay/iberia", null)).toEqual({ page: "theatre", eventId: "iberia" });
    mountAt("/replay/iberia-test?cinema=1", null);
    await settle();
    expect(window.location.pathname).toBe("/history/iberia-test");
    expect(window.location.search).toBe("?cinema=1");
  });
});
