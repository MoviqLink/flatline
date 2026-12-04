import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Sparkline } from "./Sparkline.js";

afterEach(cleanup);
const d = (values: (number | null)[]): string =>
  render(<Sparkline values={values} summary="s" />)
    .container.querySelector("path")
    ?.getAttribute("d") ?? "";
const n = (k: number): null[] => Array<null>(k).fill(null);

describe("Sparkline", () => {
  it("joins values that are one step apart in a series with nulls between them", () => {
    const path = d([1, ...n(3), 2, ...n(3), 3]);
    expect(path.match(/M/g)).toHaveLength(1);
    expect(path.match(/L/g)).toHaveLength(2);
  });
  it("lifts the pen across a gap of nine nulls", () => {
    const path = d([1, ...n(3), 2, ...n(9), 3]);
    expect(path.match(/M/g)).toHaveLength(2);
    expect(path.match(/L/g)).toHaveLength(1);
  });
  it("describes the scale in megawatts and leaves an isolated measurement visible", () => {
    const plot = render(<Sparkline values={[null, 500, null]} unit="MW" summary="Demand." />);
    expect(plot.getByRole("img")).toHaveAccessibleName("Demand. Scale from 0 to 500 MW.");
    expect(plot.container.querySelector("circle")).not.toBeNull();
  });
  it("draws one point and an empty series without failing", () => {
    expect(d([null, 5, null]).match(/M/g)).toHaveLength(1);
    expect(d([null, null])).toBe("");
  });
});
