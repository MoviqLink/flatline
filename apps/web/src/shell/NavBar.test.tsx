import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Router } from "../router/Router.js";
import { NavBar } from "./NavBar.js";

beforeEach(() => window.history.replaceState(null, "", "/sources"));
afterEach(cleanup);

describe("NavBar", () => {
  it("has five links reachable by keyboard in order", async () => {
    render(
      <Router>
        <NavBar />
      </Router>,
    );
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(5);
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/",
      "/",
      "/replay",
      "/scoreboard",
      "/sources",
    ]);
    const user = userEvent.setup();
    await user.tab();
    expect(links[0]).toHaveFocus();
    await user.tab();
    expect(links[1]).toHaveFocus();
  });

  it("marks the active page", () => {
    render(
      <Router>
        <NavBar />
      </Router>,
    );
    expect(screen.getByRole("link", { name: "Sources" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
  });

  it("keeps Replay current inside a theatre", () => {
    window.history.replaceState(null, "", "/replay/x");
    render(
      <Router>
        <NavBar />
      </Router>,
    );
    expect(screen.getByRole("link", { name: "Replay" })).toHaveAttribute("aria-current", "page");
  });
});
