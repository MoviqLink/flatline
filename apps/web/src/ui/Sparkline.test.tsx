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
  it("draws one point and an empty series without failing", () => {
    expect(d([null, 5, null]).match(/M/g)).toHaveLength(1);
    expect(d([null, null])).toBe("");
  });
});
