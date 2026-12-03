import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Router, useRouter, type RouterValue } from "./Router.js";

let nav: RouterValue["navigate"] = () => undefined;
function Grab(): null {
  nav = useRouter().navigate;
  return null;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("navigate and the scroll", () => {
  it("goes to the top when the path changes and keeps the scroll when only the query does", () => {
    window.history.replaceState(null, "", "/grid");
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    render(
      <Router>
        <Grab />
      </Router>,
    );
    act(() => nav("/grid?x=1"));
    expect(scrollTo).not.toHaveBeenCalled();
    act(() => nav("/devices"));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });
});
