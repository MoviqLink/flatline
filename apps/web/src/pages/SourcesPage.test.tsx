// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import { shownCredit } from "../sources/WitnessRow.js";
import { SourcesList, SourcesPage, ISC_NOTICE, NATURAL_EARTH_CREDIT } from "./SourcesPage.js";

const fixture = {
  witnesses: WITNESS_REGISTRY.map((e) => ({
    id: e.id,
    name: `Name of ${e.id}`,
    terms: `Terms of ${e.id}`,
    ownerUrl: `https://example.org/${e.id}`,
  })),
};
const okFetch = (body: unknown): typeof fetch =>
  (() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve(body) })) as unknown as typeof fetch;
const noFetch = (() => Promise.reject(new Error("missing"))) as unknown as typeof fetch;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("SourcesPage", () => {
  it("renders one row per entry with the exact credit line and storage wording", async () => {
    const { container } = render(<SourcesPage fetchImpl={okFetch(fixture)} />);
    await screen.findByText("Name of ripe-atlas");
    expect(container.querySelectorAll("li[data-witness]")).toHaveLength(WITNESS_REGISTRY.length);
    for (const e of WITNESS_REGISTRY) {
      const row = container.querySelector(`li[data-witness="${e.id}"]`)!;
      expect(row.querySelector('[data-field="credit"]')?.textContent).toBe(
        shownCredit(e.creditLine),
      );
      expect(row.querySelector('[data-field="storage"]')?.textContent).toBe(
        e.storable ? "Stored here" : "Not stored here",
      );
      expect(row.querySelector("a")?.getAttribute("href")).toBe(`https://example.org/${e.id}`);
    }
  });

  it("shows the Natural Earth and ISC lines and no image", async () => {
    const { container } = render(<SourcesPage fetchImpl={okFetch(fixture)} />);
    expect(screen.getByText(NATURAL_EARTH_CREDIT)).toBeInTheDocument();
    expect(screen.getByText(ISC_NOTICE)).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
    await waitFor(() => expect(screen.getByText("Name of ioda")).toBeInTheDocument());
  });

  it("falls back to Terms not on record and logs ids when sources.json is missing", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { container } = render(<SourcesPage fetchImpl={noFetch} />);
    expect(container.querySelectorAll("li[data-witness]")).toHaveLength(WITNESS_REGISTRY.length);
    expect(screen.getAllByText("Terms not on record").length).toBeGreaterThanOrEqual(
      WITNESS_REGISTRY.length,
    );
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(WITNESS_REGISTRY.length));
    const first = WITNESS_REGISTRY[0]!.id;
    expect(spy.mock.calls.some((c) => String(c[0]).includes(first))).toBe(true);
  });

  it("shows the credit line of ree with no placeholder", async () => {
    const { container } = render(<SourcesPage fetchImpl={okFetch(fixture)} />);
    await screen.findByText("Name of ree");
    const credit = container.querySelector('li[data-witness="ree"] [data-field="credit"]');
    expect(credit?.textContent).not.toContain("<");
    expect(credit?.textContent?.endsWith("España.")).toBe(true);
  });

  it("logs nothing before the request for sources.json has ended", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let end: () => void = () => undefined;
    const slow = (() =>
      new Promise((resolve) => {
        end = () => resolve({ ok: false, json: () => Promise.resolve(null) });
      })) as unknown as typeof fetch;
    render(<SourcesPage fetchImpl={slow} />);
    await new Promise((r) => setTimeout(r, 10));
    expect(spy).not.toHaveBeenCalled();
    end();
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(WITNESS_REGISTRY.length));
  });

  it("shows the fallback for an entry without a credit line", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<SourcesList entries={[{ id: "x", creditLine: "" }]} sources={null} />);
    expect(screen.getAllByText("Terms not on record").length).toBeGreaterThan(0);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
