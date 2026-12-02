/** Piece 2 hand examples (design "Piece 2: Fleet drift"). */
import { describe, expect, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import {
  BINS_PER_WEEK,
  divideByDrift,
  driftRate,
  multiplyByDrift,
  updateFleetDrift,
} from "./fleet-drift.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

function run(start: number, size: number, bins: number, open: boolean): number {
  let f: number | null = start;
  for (let i = 0; i < bins; i++) f = updateFleetDrift(f, size, settings, open);
  return f as number;
}

describe("Piece 2 fleet drift", () => {
  it("has λ = 8.5952e-5 per bin for a half-life of 4 weeks", () => {
    expect(BINS_PER_WEEK).toBe(2016);
    expect(driftRate(settings)).toBeCloseTo(8.5952e-5, 9);
  });

  it("sets F to the first size", () => {
    expect(updateFleetDrift(null, 87, settings, false)).toBe(87);
  });

  it("moves 100 to 100.000860 after one bin at size 110", () => {
    expect(run(100, 110, 1, false)).toBeCloseTo(100.00086, 6);
  });

  it("reaches 110 - 10 × 2^(-1/4) = 101.5910 after one week", () => {
    const closed = 110 - 10 * 2 ** -0.25;
    expect(closed).toBeCloseTo(101.591, 3);
    expect(run(100, 110, BINS_PER_WEEK, false)).toBeCloseTo(closed, 9);
  });

  it("does not move while an Episode is open", () => {
    expect(run(100, 110, BINS_PER_WEEK, true)).toBe(100);
    expect(updateFleetDrift(null, 50, settings, true)).toBeNull();
  });

  it("moves again once the Episode closes", () => {
    const frozen = run(100, 0, 100, true);
    expect(frozen).toBe(100);
    const after = updateFleetDrift(frozen, 110, settings, false) as number;
    expect(after).toBeGreaterThan(100);
  });

  it("divides a weekly value by the drift and multiplies it back", () => {
    expect(divideByDrift(50, 100)).toBe(0.5);
    expect(multiplyByDrift(0.5, 100)).toBe(50);
    expect(divideByDrift(50, null)).toBe(50);
  });
});
