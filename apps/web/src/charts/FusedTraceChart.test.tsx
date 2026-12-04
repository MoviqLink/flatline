// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { iberiaTestBundle as bundle } from "../test-support/iberia-test-bundle.js";
import { DARK_SHARE_WHAT, LATER_LINE, REAL_TIME_LINE } from "../copy/glossary-text.js";
import { FusedTraceChart } from "./FusedTraceChart.js";

const bin = (i: number): number => bundle.bins[i] as number;
const base = { bundle, zone: "ES", hindsightOn: false, mode: "development" as const };
const stroke = (c: HTMLElement, name: string): string | null =>
  c.querySelector(`[data-trace="${name}"]`)?.getAttribute("stroke") ?? null;

describe("FusedTraceChart", () => {
  it("is --light while the level is none or watch", () => {
    for (const i of [2, 6]) {
      const { container } = render(<FusedTraceChart {...base} currentBin={bin(i)} />);
      expect(stroke(container, "realtime")).toBe("var(--light)");
    }
  });

  it("is --confirmed while the level is confirmed", () => {
    const { container } = render(<FusedTraceChart {...base} currentBin={bin(8)} />);
    expect(stroke(container, "realtime")).toBe("var(--confirmed)");
    expect(container.querySelector('[data-chart="band"]')).not.toBeNull();
  });

  it("shows a Hindsight trace beside the real-time one, never instead of it", () => {
    const { container } = render(<FusedTraceChart {...base} hindsightOn currentBin={bin(8)} />);
    expect(container.querySelector('[data-trace="realtime"]')).not.toBeNull();
    expect(container.querySelector('[data-trace="hindsight"]')).not.toBeNull();
    expect(container.textContent).toContain(LATER_LINE);
    expect(container.textContent).toContain("Later estimate, last:");
    expect(
      container.querySelector('[data-chart="hindsight-summary"] .figure-certainty')?.textContent,
    ).toContain("hindsight");
  });

  it("draws no Hindsight trace when the toggle is off", () => {
    const { container } = render(<FusedTraceChart {...base} currentBin={bin(8)} />);
    expect(container.querySelector('[data-trace="hindsight"]')).toBeNull();
    expect(container.textContent).not.toContain(LATER_LINE);
    expect(container.textContent).toContain(REAL_TIME_LINE);
    expect(container.textContent).toContain(DARK_SHARE_WHAT);
  });

  it("leaves a gap and says so when the current Bin has no hindsight result", () => {
    const missing = String(bin(8));
    const rest = { ...bundle.hindsight.ES! };
    delete rest[missing];
    const b = { ...bundle, hindsight: { ...bundle.hindsight, ES: rest } };
    const { container } = render(
      <FusedTraceChart {...base} bundle={b} hindsightOn currentBin={bin(8)} />,
    );
    expect(container.querySelector('[data-chart="hindsight-missing"]')?.textContent).toBe(
      "No hindsight result for this bin",
    );
    expect(
      container.querySelector('[data-trace="hindsight"]')?.getAttribute("data-trace-runs"),
    ).toBe("2");
    expect(
      container.querySelector('[data-trace="realtime"]')?.getAttribute("data-trace-runs"),
    ).toBe("1");
  });

  it("marks the current Bin and the onset, and summarises through Figure", () => {
    const { container } = render(<FusedTraceChart {...base} currentBin={bin(3)} />);
    expect(container.querySelector('[data-chart="current-bin"]')).not.toBeNull();
    expect(container.querySelector('[data-chart="onset"]')).not.toBeNull();
    expect(container.querySelectorAll(".chart-summary [data-figure='ok']")).toHaveLength(3);
  });
});
