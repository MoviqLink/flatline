import { describe, expect, it } from "vitest";
import {
  isIodaResponse,
  isIodaSeries,
  isIodaSeriesHeader,
  isIodaSeriesList,
  isNumbersAndNulls,
} from "./guards.js";

const series = {
  datasource: "ping-slash24",
  from: 1000,
  step: 600,
  values: [10, null, 12],
};

describe("ioda guards", () => {
  it("accepts a flat series", () => {
    expect(isIodaSeries(series)).toBe(true);
  });

  it("accepts a list of series", () => {
    expect(isIodaSeriesList([series, { ...series, datasource: "bgp" }])).toBe(true);
  });

  it("accepts an envelope with a data array and a null error", () => {
    expect(isIodaResponse({ data: [[series]], error: null })).toBe(true);
  });

  it("rejects an envelope without data", () => {
    expect(isIodaResponse({ error: null })).toBe(false);
    expect(isIodaResponse({ data: "x", error: null })).toBe(false);
    expect(isIodaResponse(null)).toBe(false);
  });

  it("rejects a series with a nested value, but keeps its header valid", () => {
    const nested = { ...series, values: [1, [2], 3] };
    expect(isIodaSeries(nested)).toBe(false);
    expect(isIodaSeriesHeader(nested)).toBe(true);
    expect(isIodaSeriesList([series, nested])).toBe(false);
  });

  it("rejects an object inside values", () => {
    expect(isNumbersAndNulls([1, { a: 1 }])).toBe(false);
    expect(isNumbersAndNulls([1, null, 2])).toBe(true);
    expect(isNumbersAndNulls("abc")).toBe(false);
  });

  it("rejects a series with a missing or non-positive step", () => {
    const noStep: Record<string, unknown> = { ...series };
    delete noStep["step"];
    expect(isIodaSeries(noStep)).toBe(false);
    expect(isIodaSeries({ ...series, step: 0 })).toBe(false);
    expect(isIodaSeries({ ...series, step: -300 })).toBe(false);
    expect(isIodaSeries({ ...series, from: "1000" })).toBe(false);
  });
});
