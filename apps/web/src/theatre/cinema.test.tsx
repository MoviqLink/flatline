// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBundle } from "../data/BundleContext.js";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { mountApp } from "../test-support/theatre-harness.js";

vi.mock("../map/Map.js", () => ({
  default: function FakeMap() {
    const { setSelectedZone } = useBundle();
    return (
      <button type="button" onClick={() => setSelectedZone("ES")}>
        map click ES
      </button>
    );
  },
}));

afterEach(cleanup);
const PATH = "/replay/iberia-test";
const slider = (): HTMLElement => screen.getByRole("slider", { name: "Replay time" });

describe("cinema mode", () => {
  it("is the class from ?cinema=1 and keeps map, clock, level word and credit lines", async () => {
    const { container } = mountApp(`${PATH}?cinema=1`);
    await screen.findByRole("button", { name: "map click ES" });
    expect(container.querySelector(".page-root")).toHaveClass("cinema");
    const readout = container.querySelector(".cinema-readout") as HTMLElement;
    expect(readout.textContent).toMatch(/Quiet|Watch|Confirmed|No data/);
    for (const line of iberiaTestBundle.creditLines) expect(readout.textContent).toContain(line);
    expect(container.querySelector(".timebar-now")?.textContent).toMatch(/UTC/);
  });

  it("has no link to cinema mode on any page of the theatre", async () => {
    const { container } = mountApp(PATH);
    await screen.findByRole("button", { name: "map click ES" });
    const hrefs = Array.from(container.querySelectorAll("a")).map(
      (a) => a.getAttribute("href") ?? "",
    );
    expect(hrefs.filter((h) => h.includes("cinema"))).toEqual([]);
  });

  it("leaves cinema on Escape without changing selection or bin", async () => {
    const user = userEvent.setup();
    const { container } = mountApp(`${PATH}?cinema=1&x=2`);
    await user.click(await screen.findByRole("button", { name: "map click ES" }));
    fireEvent.keyDown(slider(), { key: "End" });
    const bin = slider().getAttribute("aria-valuenow");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(window.location.search).toBe("?x=2");
    expect(container.querySelector(".page-root")).not.toHaveClass("cinema");
    expect(slider().getAttribute("aria-valuenow")).toBe(bin);
    expect(container.querySelector('[data-zone="ES"] [aria-pressed="true"]')).not.toBeNull();
  });

  it("ignores Escape when not in cinema mode", async () => {
    mountApp(`${PATH}?x=2`);
    await screen.findByRole("button", { name: "map click ES" });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(window.location.search).toBe("?x=2");
  });

  it("keeps the scrubber keys working under the class and leaves the zone alone", async () => {
    const user = userEvent.setup();
    mountApp(`${PATH}?cinema=1`);
    await user.click(await screen.findByRole("button", { name: "map click ES" }));
    const before = slider().getAttribute("aria-valuenow");
    fireEvent.keyDown(slider(), { key: "End" });
    expect(slider().getAttribute("aria-valuenow")).not.toBe(before);
    expect(document.querySelector('[data-zone="ES"] [aria-pressed="true"]')).not.toBeNull();
  });
});
