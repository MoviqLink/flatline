// @vitest-environment jsdom
// Feature: observatory-map, Property 10: A null Series point always draws a gap, never a zero,
// the lowest value, or an interpolation.
// **Validates: Requirements 15.2**
import { cleanup, render } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { iberiaTestBundle as bundle } from "../test-support/iberia-test-bundle.js";
import { buildSegments, type LinePoint } from "./line-path.js";
import { PLOT } from "./ChartFrame.js";
import { makeTimeScale, makeValueScale } from "./scale.js";
import { summarise } from "./summary.js";
import { WitnessChart } from "./WitnessChart.js";

afterEach(cleanup);

const base = (bundle.series.ES ?? []).find((s) => s.family === "citizen-sensors")!;
const BINS = Array.from({ length: 12 }, (_, i) => 1_700_000_000 + i * 300);

// Values sit in 0.1..1 so that a drawn zero or a "lowest" y would be distinguishable.
const seriesArb = fc
  .array(fc.option(fc.double({ min: 0.1, max: 1, noNaN: true }), { nil: null }), {
    minLength: BINS.length,
    maxLength: BINS.length,
  })
  .filter((vs) => vs.some((v) => v === null));

const toPoints = (vs: readonly (number | null)[]): LinePoint[] =>
  vs.map((value, i) => ({ t: BINS[i] as number, value }));

/** Every drawn vertex of the "series" trace as "x,y" text, read from the DOM. */
function drawn(container: HTMLElement): { runs: number; vertices: string[] } {
  const g = container.querySelector('[data-trace="series"]')!;
  const vertices: string[] = [];
  g.querySelectorAll("polyline").forEach((p) =>
    vertices.push(...(p.getAttribute("points") ?? "").split(" ").filter(Boolean)),
  );
  g.querySelectorAll("circle").forEach((c) =>
    vertices.push(
      `${Number(c.getAttribute("cx")).toFixed(1)},${Number(c.getAttribute("cy")).toFixed(1)}`,
    ),
  );
  return { runs: g.querySelectorAll("polyline, circle").length, vertices };
}

describe("Property 10: null points are gaps", () => {
  it("draws exactly the non-null points, one run per stretch, and never a vertex at a null bin", () => {
    fc.assert(
      fc.property(seriesArb, (vs) => {
        const points = toPoints(vs);
        const series = { ...base, points, rawPoints: null };
        const { container, unmount } = render(
          <WitnessChart
            series={series}
            bins={BINS}
            currentBin={BINS[0] as number}
            onset={null}
            mode="development"
          />,
        );
        const scale = makeTimeScale(BINS, PLOT.left, PLOT.right);
        const y = makeValueScale(
          series.unit,
          vs.filter((v): v is number => v !== null),
          PLOT.top,
          PLOT.bottom,
        );
        const expected = points
          .filter((p) => p.value !== null)
          .map(
            (p) => `${(scale.xOf(p.t) as number).toFixed(1)},${y(p.value as number).toFixed(1)}`,
          );
        const { runs, vertices } = drawn(container);
        const nullXs = points
          .filter((p) => p.value === null)
          .map((p) => (scale.xOf(p.t) as number).toFixed(1));
        const result =
          [...vertices].sort().join("|") === [...expected].sort().join("|") &&
          runs === buildSegments(points).length &&
          vertices.every((v) => !nullXs.includes(v.split(",")[0] as string));
        unmount();
        return result;
      }),
      { numRuns: 100 },
    );
  });

  it("a null never ends up as zero or as an interpolated value: every run contains only non-null values", () => {
    fc.assert(
      fc.property(seriesArb, (vs) => {
        const points = toPoints(vs);
        const runs = buildSegments(points);
        const flat = runs.flat();
        return (
          flat.every((p) => p.value !== null) &&
          flat.length === vs.filter((v) => v !== null).length &&
          runs.every((r) =>
            r.every((p, i) => i === 0 || (p.t as number) - (r[i - 1]!.t as number) === 300),
          )
        );
      }),
      { numRuns: 100 },
    );
  });

  it("the summary ignores nulls: it equals the summary of the non-null points alone", () => {
    fc.assert(
      fc.property(seriesArb, (vs) => {
        const points = toPoints(vs);
        const nonNull = points.filter((p) => p.value !== null);
        const s = summarise(points);
        const t = summarise(nonNull);
        const min = Math.min(...nonNull.map((p) => p.value as number));
        return (
          JSON.stringify(s) === JSON.stringify(t) &&
          s.lowest?.value === min &&
          s.first?.value === nonNull[0]?.value &&
          s.last?.value === nonNull[nonNull.length - 1]?.value
        );
      }),
      { numRuns: 100 },
    );
  });

  it("an all-null series draws nothing and says No values", () => {
    const points = toPoints(BINS.map(() => null));
    const { container } = render(
      <WitnessChart
        series={{ ...base, points, rawPoints: null }}
        bins={BINS}
        currentBin={BINS[0] as number}
        onset={null}
        mode="development"
      />,
    );
    expect(drawn(container).vertices).toEqual([]);
    expect(summarise(points).text).toBe("No values");
  });
});
