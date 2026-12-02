// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iberiaTestBundle as bundle } from "../test-support/iberia-test-bundle.js";
import { onsetOf, makeTimeScale } from "./scale.js";
import { WitnessChart } from "./WitnessChart.js";

afterEach(() => vi.restoreAllMocks());

const onset = onsetOf(bundle.verifiedAccount);
const props = {
  bins: bundle.bins,
  currentBin: bundle.bins[8] as number,
  onset,
  mode: "development" as const,
};
const sensors = (bundle.series.ES ?? []).find((s) => s.family === "citizen-sensors")!;
const grid = (bundle.series.ES ?? []).find((s) => s.family === "grid")!;
const radio = (bundle.series.PT ?? [])[0]!;

describe("WitnessChart", () => {
  it("draws the raw line and the credit line when rawPoints is present", () => {
    const { container } = render(<WitnessChart series={sensors} {...props} />);
    expect(container.querySelector('[data-trace="raw"]')).not.toBeNull();
    expect(container.querySelector('[data-trace="series"]')).not.toBeNull();
    expect(container.querySelector('[data-chart="raw-missing"]')).toBeNull();
    expect(container.textContent).toContain(sensors.creditLine);
  });

  it("says Raw series not stored here with credit and link when rawPoints is null", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { container } = render(<WitnessChart series={grid} {...props} />);
    const line = container.querySelector('[data-chart="raw-missing"]') as HTMLElement;
    expect(line.textContent).toContain("Raw series not stored here");
    expect(line.textContent).toContain(grid.creditLine);
    expect(line.querySelector("a")?.getAttribute("href")).toBe(grid.ownerUrl);
    expect(container.querySelector('[data-trace="raw"]')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("has a text summary whose values render through Figure", () => {
    const { container } = render(<WitnessChart series={sensors} {...props} />);
    expect(container.querySelectorAll(".chart-summary [data-figure='ok']")).toHaveLength(3);
    expect(container.querySelector("svg")?.getAttribute("aria-label")).toContain("first 0.00");
    expect(container.querySelector(".chart-summary")?.textContent).toContain("measured");
  });

  it("marks the current Bin and the onset at the right x", () => {
    const { container } = render(<WitnessChart series={sensors} {...props} />);
    const scale = makeTimeScale(bundle.bins, 8, 352);
    const cur = container.querySelector('[data-chart="current-bin"]')!;
    expect(Number(cur.getAttribute("x1"))).toBeCloseTo(scale.xOf(props.currentBin)!, 6);
    const mark = container.querySelector('[data-chart="onset"]')!;
    expect(mark.getAttribute("data-onset-label")).toBe("Verified onset");
    expect(Number(mark.querySelector("line")!.getAttribute("x1"))).toBeCloseTo(
      scale.xOfTime(onset!.t)!,
      6,
    );
  });

  it("breaks the line at a null point", () => {
    const { container } = render(<WitnessChart series={radio} {...props} />);
    expect(container.querySelector('[data-trace="series"]')?.getAttribute("data-trace-runs")).toBe(
      "2",
    );
  });
});
