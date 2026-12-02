import { describe, expect, it } from "vitest";
import { fillOpacity, litShareOf } from "./style.js";

describe("fillOpacity", () => {
  it("is 0.15 + 0.85 x lit share at none and watch", () => {
    for (const level of ["none", "watch"] as const) {
      expect(fillOpacity(level, 0)).toBeCloseTo(0.15, 12);
      expect(fillOpacity(level, 0.5)).toBeCloseTo(0.575, 12);
      expect(fillOpacity(level, 1)).toBeCloseTo(1, 12);
    }
  });
  it("is null (no fill) at confirmed, never 0", () => {
    expect(fillOpacity("confirmed", 0)).toBeNull();
    expect(fillOpacity("confirmed", 1)).toBeNull();
  });
});

describe("litShareOf", () => {
  it("is 1 minus the dark share, clamped", () => {
    expect(litShareOf(0.15)).toBeCloseTo(0.85, 12);
    expect(litShareOf(-0.2)).toBe(1);
    expect(litShareOf(1.4)).toBe(0);
  });
});
