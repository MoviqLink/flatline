import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";

describe("contrastRatio", () => {
  it("is 21 for black on white", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });
  it("is 1 for equal colours", () => {
    expect(contrastRatio("#8d96a8", "#8D96A8")).toBeCloseTo(1, 10);
  });
});
