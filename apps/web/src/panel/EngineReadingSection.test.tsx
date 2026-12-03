// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReplayBundle, ZoneResult } from "@flatline/catalog-types";
import { FusedTraceChart } from "../charts/FusedTraceChart.js";
import { FIGURE_WITHHELD } from "../figure/Figure.js";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { EngineReadingSection, NO_FIGURES } from "./EngineReadingSection.js";

afterEach(cleanup);

const bins = iberiaTestBundle.bins;
const blank = (r: ZoneResult): ZoneResult => ({ ...r, witnesses: { ...r.witnesses, used: [] } });
const without = (n: number): ReplayBundle => ({
  ...iberiaTestBundle,
  results: {
    ...iberiaTestBundle.results,
    ES: Object.fromEntries(
      Object.entries(iberiaTestBundle.results["ES"] ?? {}).map(([k, r]) => [
        k,
        bins.slice(0, n).includes(Number(k)) ? blank(r) : r,
      ]),
    ),
  },
});

const pointsIn = (c: HTMLElement): number =>
  c.querySelectorAll("[data-trace=realtime] circle").length +
  Array.from(c.querySelectorAll("[data-trace=realtime] polyline")).reduce(
    (n, p) => n + (p.getAttribute("points") ?? "").trim().split(/\s+/).length,
    0,
  );

describe("bins with no used witness", () => {
  it("are no point of the fused trace and give no withheld figure", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const all = render(
      <FusedTraceChart
        bundle={iberiaTestBundle}
        zone="ES"
        currentBin={bins[8] as number}
        hindsightOn={false}
        mode="production"
      />,
    );
    const full = pointsIn(all.container);
    cleanup();
    const some = render(
      <FusedTraceChart
        bundle={without(2)}
        zone="ES"
        currentBin={bins[8] as number}
        hindsightOn={false}
        mode="production"
      />,
    );
    expect(pointsIn(some.container)).toBe(full - 2);
    expect(some.container.textContent).not.toContain(FIGURE_WITHHELD);
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });

  it("show NO_FIGURES in place of the two figures of the engine section", () => {
    const r = blank(iberiaTestBundle.results["ES"]?.[String(bins[0])] as ZoneResult);
    render(<EngineReadingSection result={r} mode="production" />);
    expect(screen.getByText(NO_FIGURES)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(FIGURE_WITHHELD);
    expect(document.querySelector("[data-figure]")).toBeNull();
  });
});
