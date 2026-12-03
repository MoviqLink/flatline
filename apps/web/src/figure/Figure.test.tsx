// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { ScoreboardFact } from "@flatline/catalog-types";
import { Figure, FIGURE_WITHHELD, toInstant, type FigureProps } from "./Figure.js";
import { formatCount, formatInterval, formatProbability } from "./format.js";

const ONSET = 1745836380; // 2025-04-28T10:33:00Z

const base: FigureProps = {
  value: 0.93,
  unit: "probability",
  sourceId: ["ripe-atlas"],
  observedAt: ONSET,
  retrievedAt: ONSET + 60,
  certainty: "inferred",
  mode: "development",
};

afterEach(() => vi.restoreAllMocks());

describe("Figure", () => {
  it("renders value, unit, source credit, UTC time and certainty", () => {
    const { container } = render(<Figure {...base} />);
    const text = container.textContent ?? "";
    expect(text).toContain("0.93");
    expect(text).toContain("probability");
    expect(text).toContain("Data: RIPE Atlas (RIPE NCC)");
    expect(text).toContain("2025-04-28 10:33 UTC");
    expect(text).toContain("inferred");
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".figure")).not.toBeNull();
  });

  it("gives the same text for epoch seconds and ISO strings (ScoreboardFact)", () => {
    const fact: ScoreboardFact = {
      value: 0.93,
      unit: "probability",
      sourceId: ["ripe-atlas"],
      observedAt: "2025-04-28T10:33:00Z",
      retrievedAt: "2025-04-28T10:34:00Z",
      certainty: "inferred",
    };
    const a = render(<Figure {...base} />).container.textContent;
    const b = render(<Figure {...fact} mode="development" />).container.textContent;
    expect(b).toBe(a);
    expect(toInstant("2025-04-28T10:33:00Z").getTime()).toBe(toInstant(ONSET).getTime());
  });

  it("appends provisional, hindsight, or both in that order", () => {
    const only = render(<Figure {...base} provisional />).container.textContent;
    expect(only).toContain("inferred provisional");
    const hind = render(<Figure {...base} hindsight />).container.textContent;
    expect(hind).toContain("inferred hindsight");
    const both = render(<Figure {...base} provisional hindsight />).container.textContent;
    expect(both).toContain("inferred provisional hindsight");
  });

  it("throws naming the field in development", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<Figure {...base} sourceId={[]} />)).toThrow(
      "Figure is missing required field: sourceId",
    );
    expect(() => render(<Figure {...base} certainty="guess" />)).toThrow(
      "Figure is missing required field: certainty",
    );
  });

  it("withholds the figure and logs in production, without throwing", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { container } = render(<Figure {...base} sourceId={[]} mode="production" />);
    expect(container.textContent).toContain(FIGURE_WITHHELD);
    expect(container.textContent).not.toContain("0.93");
    expect(log).toHaveBeenCalledWith("Figure is missing required field: sourceId");
  });
});

describe("format", () => {
  it("formats probability, interval and count", () => {
    expect(formatProbability(0.93)).toBe("0.93");
    expect(formatInterval(0.15, 0.11, 0.19)).toBe("0.15 (0.11 to 0.19)");
    expect(formatCount(6294)).toBe("6,294");
    expect(formatCount(812)).toBe("812");
    expect(formatCount(1234567)).toBe("1,234,567");
  });
});

describe("Figure credit line", () => {
  const source = (ids: string[]): string =>
    render(<Figure {...base} sourceId={ids} />).container.querySelector(".figure-source")
      ?.textContent ?? "";

  it("cuts the placeholder of a registry credit line", () => {
    const text = source(["ree"]);
    expect(text).not.toContain("<");
    expect(text.endsWith("España.")).toBe(true);
  });

  it("leaves a credit line without a placeholder as it is", () => {
    const line = WITNESS_REGISTRY.find((e) => e.id === "ioda")?.creditLine;
    expect(source(["ioda"])).toBe(line);
  });
});
