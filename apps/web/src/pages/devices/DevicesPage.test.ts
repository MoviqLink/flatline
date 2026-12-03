import { describe, expect, it } from "vitest";
import { stateWith } from "../../test-support/live-state.js";
import { zonesByShare } from "./DevicesPage.js";

describe("zonesByShare", () => {
  it("puts the lowest reporting share first and zones with no share last", () => {
    const state = stateWith(["none", "none", "none"]);
    const f = (reported: number) => ({ reported: { value: reported }, expected: { value: 10 } });
    const family = {
      label: "x",
      worldwide: null,
      byZone: { PT: f(2), FR: f(9) },
      shareByZone: {},
      note: null,
    };
    const order = zonesByShare(state, [["x", family as never]]);
    expect(order).toEqual(["PT", "FR", "ES"]);
  });
});
