import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LIVE_FEED_NOT_CONNECTED, REPLAY_A_RECORDED_EVENT } from "../copy/copy.js";
import { findForbiddenWords } from "../copy/word-rule.js";
import { Router } from "../router/Router.js";
import { HomePage, NO_ZONE_DRAWN } from "./HomePage.js";

afterEach(cleanup);

describe("HomePage", () => {
  it("states the live feed is not connected and why no zone is drawn", () => {
    const { container } = render(
      <Router>
        <HomePage />
      </Router>,
    );
    expect(screen.getAllByText(LIVE_FEED_NOT_CONNECTED).length).toBe(2);
    expect(screen.getByText(NO_ZONE_DRAWN)).toBeInTheDocument();
    // The one "Made with Natural Earth" line belongs to the map chunk, not to this page.
    expect(container.querySelector(".home-page > .map-credit")).toBeNull();
    expect(screen.getByRole("link", { name: REPLAY_A_RECORDED_EVENT })).toHaveAttribute(
      "href",
      "/replay",
    );
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/all quiet/i);
    expect(text).not.toMatch(/\d/);
    expect(text).not.toMatch(/\b(none|watch|confirmed|quiet)\b/i);
    expect(findForbiddenWords(container)).toEqual([]);
  });
});
