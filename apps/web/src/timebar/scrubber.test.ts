import { describe, expect, it } from "vitest";
import { binToPosition, positionToBin, stepBin } from "./scrubber.js";

const even = [0, 300, 600, 900, 1200];
const uneven = [0, 300, 900, 1000];

describe("binToPosition", () => {
  it("places first, middle and last Bin", () => {
    expect(binToPosition(0, even, 400)).toBe(0);
    expect(binToPosition(2, even, 400)).toBe(200);
    expect(binToPosition(4, even, 400)).toBe(400);
  });
  it("places uneven Bins by index, evenly along the track", () => {
    expect(binToPosition(2, uneven, 900)).toBe(600);
  });
  it("gives 0 for one Bin and for width 0", () => {
    expect(binToPosition(0, [5], 300)).toBe(0);
    expect(binToPosition(3, even, 0)).toBe(0);
  });
});

describe("positionToBin", () => {
  it("round-trips on unrounded positions", () => {
    for (const bins of [even, uneven]) {
      for (let i = 0; i < bins.length; i++) {
        expect(positionToBin(binToPosition(i, bins, 333), bins, 333)).toBe(i);
      }
    }
  });
  it("picks the nearest Bin and clamps outside the track", () => {
    expect(positionToBin(140, even, 400)).toBe(1);
    expect(positionToBin(-50, even, 400)).toBe(0);
    expect(positionToBin(900, even, 400)).toBe(4);
  });
  it("gives 0 for one Bin and for width 0 without dividing by zero", () => {
    expect(positionToBin(10, [5], 300)).toBe(0);
    expect(positionToBin(10, even, 0)).toBe(0);
  });
});

describe("stepBin", () => {
  it("moves one Bin and stays in range", () => {
    expect(stepBin(2, 5, "left")).toBe(1);
    expect(stepBin(2, 5, "right")).toBe(3);
    expect(stepBin(0, 5, "left")).toBe(0);
    expect(stepBin(4, 5, "right")).toBe(4);
  });
  it("jumps to the ends", () => {
    expect(stepBin(2, 5, "home")).toBe(0);
    expect(stepBin(2, 5, "end")).toBe(4);
    expect(stepBin(0, 1, "end")).toBe(0);
  });
});
