import { describe, expect, it } from "vitest";
import { buildSegments } from "./line-path.js";
import { makeTimeScale, makeValueScale, onsetOf } from "./scale.js";
import { NO_VALUES, summarise } from "./summary.js";
import { binToPosition } from "../timebar/scrubber.js";

const pts = (values: (number | null)[]) => values.map((value, i) => ({ t: 100 + i * 10, value }));

describe("buildSegments", () => {
  it("splits at a null in the middle and keeps no null value", () => {
    const runs = buildSegments(pts([0.1, 0.2, null, 0.4, 0.5]));
    expect(runs.map((r) => r.map((p) => p.value))).toEqual([
      [0.1, 0.2],
      [0.4, 0.5],
    ]);
  });
  it("handles leading and trailing nulls", () => {
    const runs = buildSegments(pts([null, 0.3, 0.4, null]));
    expect(runs.map((r) => r.map((p) => p.value))).toEqual([[0.3, 0.4]]);
  });
  it("gives no segment when every point is null", () => {
    expect(buildSegments(pts([null, null, null]))).toEqual([]);
  });
  it("does not turn a null into zero or the lowest value", () => {
    const flat = buildSegments(pts([0.5, null, 0.5])).flat();
    expect(flat.map((p) => p.value)).toEqual([0.5, 0.5]);
  });
});

describe("summarise", () => {
  it("gives first, lowest with its time and last, ignoring nulls", () => {
    const s = summarise(pts([null, 0.4, 0.1, null, 0.3, null]));
    expect(s.first).toEqual({ t: 110, value: 0.4 });
    expect(s.lowest).toEqual({ t: 120, value: 0.1 });
    expect(s.last).toEqual({ t: 140, value: 0.3 });
    expect(s.text).toBe("");
  });
  it("says No values when all are null or the list is empty", () => {
    expect(summarise(pts([null, null])).text).toBe(NO_VALUES);
    expect(summarise([]).first).toBeNull();
  });
});

describe("time scale", () => {
  const bins = [1000, 1300, 1600, 1900];
  it("places Bins exactly where the scrubber does, by index", () => {
    const s = makeTimeScale(bins, 8, 352);
    bins.forEach((b, i) => expect(s.xOf(b)).toBeCloseTo(8 + binToPosition(i, bins, 344), 9));
  });
  it("places an instant between Bins and rejects one outside the range", () => {
    const s = makeTimeScale(bins, 0, 300);
    expect(s.xOfTime(1150)).toBeCloseTo(50, 9);
    expect(s.xOfTime(999)).toBeNull();
    expect(s.xOf(1001)).toBeNull();
  });
  it("puts a single Bin at the left edge", () => {
    expect(makeTimeScale([5], 8, 352).xOf(5)).toBe(8);
  });
  it("names the verified onset, else the assumed one", () => {
    const a = { verifiedOnsetUtc: "2025-04-28T10:33Z", assumedOnsetUtc: "2025-04-28T10:33:00Z" };
    expect(onsetOf(a)?.label).toBe("Verified onset");
    expect(onsetOf({ ...a, verifiedOnsetUtc: null })).toEqual({
      t: 1745836380,
      label: "Assumed onset",
    });
  });
  it("fixes share to 0..1 and scales other units by their values", () => {
    expect(makeValueScale("share", [], 0, 100)(0.25)).toBe(75);
    expect(makeValueScale("megawatts", [10, 30], 0, 100)(20)).toBe(50);
  });
});
