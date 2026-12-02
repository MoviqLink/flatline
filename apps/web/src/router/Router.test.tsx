import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Link, Router, useRouter } from "./Router.js";

function Probe(): ReturnType<typeof Link> {
  const { route } = useRouter();
  return (
    <div>
      <span data-testid="page">{route.page}</span>
      <Link href="/scoreboard">go</Link>
      <Link href="/sources" target="_blank">
        out
      </Link>
    </div>
  );
}

beforeEach(() => window.history.replaceState(null, "", "/"));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("Router", () => {
  it("changes the view and history on a link click, without a reload", () => {
    render(
      <Router>
        <Probe />
      </Router>,
    );
    const before = window.history.length;
    const stamp = document.body;
    fireEvent.click(screen.getByText("go"));
    expect(screen.getByTestId("page")).toHaveTextContent("scoreboard");
    expect(window.location.pathname).toBe("/scoreboard");
    expect(window.history.length).toBe(before + 1);
    expect(document.body).toBe(stamp);
  });

  it("restores the view on popstate", () => {
    render(
      <Router>
        <Probe />
      </Router>,
    );
    fireEvent.click(screen.getByText("go"));
    act(() => {
      window.history.replaceState(null, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(screen.getByTestId("page")).toHaveTextContent("home");
  });

  it("keeps modified clicks and targeted links native", () => {
    render(
      <Router>
        <Probe />
      </Router>,
    );
    fireEvent.click(screen.getByText("go"), { ctrlKey: true });
    expect(window.location.pathname).toBe("/");
    fireEvent.click(screen.getByText("out"));
    expect(window.location.pathname).toBe("/");
  });
});
