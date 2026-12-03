import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { formatRate } from "./format.js";
import { ShowAll } from "./ShowAll.js";

afterEach(cleanup);

describe("ShowAll", () => {
  // Property 10: Show all
  it("shows min(N, 8) rows and the control only above eight", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 30 }), (n) => {
        const { container, unmount } = render(
          <ShowAll
            items={Array.from({ length: n }, (_, i) => i)}
            render={(i) => <span>row {i}</span>}
          />,
        );
        expect(container.querySelectorAll("li")).toHaveLength(Math.min(n, 8));
        expect(screen.queryByRole("button", { name: `Show all ${n}` }) !== null).toBe(n > 8);
        unmount();
      }),
    );
  });
  it("shows eight of twenty rows, then all of them", () => {
    const { container } = render(
      <ShowAll items={Array.from({ length: 20 }, (_, i) => i)} render={(i) => <span>{i}</span>} />,
    );
    expect(container.querySelectorAll("li")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Show all 20" }));
    expect(container.querySelectorAll("li")).toHaveLength(20);
  });
});

describe("formatRate", () => {
  // Property 9: Rate rounding
  it("prints at most two decimals, or two significant digits below 0.1", () => {
    fc.assert(
      fc.property(fc.double({ min: -1e6, max: 1e6, noNaN: true }), (x) => {
        if (Math.abs(x) < 1e-6) return;
        const s = formatRate(x);
        const decimals = s.split(".")[1]?.length ?? 0;
        if (Math.abs(x) >= 0.1) expect(decimals).toBeLessThanOrEqual(2);
        else expect(s.replace(/^-?0\.0*/, "").length).toBeLessThanOrEqual(2);
      }),
    );
    expect(formatRate(1.5067502410800386)).toBe("1.51");
    expect(formatRate(0.00376)).toBe("0.0038");
  });
});
