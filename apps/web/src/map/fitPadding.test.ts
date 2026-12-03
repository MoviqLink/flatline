import { describe, expect, it } from "vitest";
import { LEGEND_LINE, LIVE_LEGEND_LINE } from "../copy/copy.js";
import { OVERLAY_HEIGHT_PX, OVERLAY_WIDTH_PX, fitPadding, legendLine } from "./view.js";

const all = (n: number) => ({ top: n, right: n, bottom: n, left: n });

describe("fitPadding", () => {
  it("holds the sizes of the overlay", () => {
    expect([OVERLAY_WIDTH_PX, OVERLAY_HEIGHT_PX]).toEqual([440, 320]);
  });
  it.each([390, 700, 1120, 1440])("with no overlay a map %i px wide gets 48 px all round", (w) => {
    expect(fitPadding(w, false)).toEqual(all(48));
  });
  it("keeps the overlay clear by width", () => {
    expect(fitPadding(390, true)).toEqual(all(48));
    expect(fitPadding(700, true)).toEqual({ ...all(48), top: 368 });
    expect(fitPadding(1120, true)).toEqual({ ...all(48), left: 488 });
    expect(fitPadding(1440, true)).toEqual({ ...all(48), left: 488 });
  });
  it("uses 48 px all round when the map is under 640 px tall", () => {
    expect(fitPadding(1440, true, 639)).toEqual(all(48));
    expect(fitPadding(1440, true, 640)).toEqual({ ...all(48), left: 488 });
  });
});

describe("legendLine", () => {
  it("is the live legend with no bundle or a live bundle, the replay legend otherwise", () => {
    expect(legendLine(null)).toBe(LIVE_LEGEND_LINE);
    expect(legendLine({ kind: "live" })).toBe(LIVE_LEGEND_LINE);
    expect(legendLine({ kind: "recorded" })).toBe(LEGEND_LINE);
  });
});
