import { describe, expect, it } from "vitest";

import { INITIAL_CUSUM, onsetStatistic } from "../onset/cusum.js";
import { uncalibratedSettings } from "../settings/uncalibrated.testkit.js";
import { computeLevel, kindLabel } from "./levels.js";

const settings = uncalibratedSettings();
const onset = settings.onsetThreshold;

describe("computeLevel", () => {
  it("uses the block threshold ln 20 = 2.996", () => {
    expect(settings.blockThreshold).toBeCloseTo(2.9957, 4);
  });

  it("is none below the onset threshold, even with two blocks above the block threshold", () => {
    const d = computeLevel(
      { zoneStatistic: onset - 0.01, blockStatistics: { a: 5, b: 5 } },
      settings,
    );
    expect(d).toEqual({ level: "none", alert: false, supportingBlocks: [] });
  });

  it("is watch with one block alone, however high it stands", () => {
    const d = computeLevel({ zoneStatistic: 40, blockStatistics: { atlas: 40 } }, settings);
    expect(d.level).toBe("watch");
    expect(d.alert).toBe(false);
    expect(d.supportingBlocks).toEqual(["atlas"]);
  });

  it("never reaches confirmed with data from one block only", () => {
    const stat = onsetStatistic([
      { family: "p", block: "atlas", state: { cusum: 30, lastZeroBin: 1 }, devicesExpected: 100 },
    ]);
    const d = computeLevel({ zoneStatistic: stat.zone, blockStatistics: stat.blocks }, settings);
    expect(d.level).toBe("watch");
    expect(d.alert).toBe(false);
  });

  it("is confirmed with two blocks above the block threshold, and raises the alert", () => {
    const d = computeLevel(
      { zoneStatistic: onset + 1, blockStatistics: { ioda: onset, atlas: 3.5, grid: 0 } },
      settings,
    );
    expect(d).toEqual({ level: "confirmed", alert: true, supportingBlocks: ["atlas", "ioda"] });
  });

  it("is watch when a second block stands exactly at the block threshold (strictly above needed)", () => {
    const d = computeLevel(
      { zoneStatistic: onset + 1, blockStatistics: { a: onset, b: settings.blockThreshold } },
      settings,
    );
    expect(d.level).toBe("watch");
  });

  it("counts a block once however many families it holds", () => {
    const stat = onsetStatistic([
      { family: "x", block: "ioda", state: { cusum: 20, lastZeroBin: 1 }, devicesExpected: 0 },
      { family: "y", block: "ioda", state: { cusum: 20, lastZeroBin: 1 }, devicesExpected: 0 },
      { family: "z", block: "grid", state: INITIAL_CUSUM, devicesExpected: 0 },
    ]);
    const d = computeLevel({ zoneStatistic: stat.zone, blockStatistics: stat.blocks }, settings);
    expect(d.level).toBe("watch");
  });
});

describe("kindLabel", () => {
  it("says disruption, cause undetermined for a confirmed undetermined kind", () => {
    const label = kindLabel("confirmed", "undetermined");
    expect(label).toBe("Disruption, cause undetermined");
    expect(label).not.toMatch(/blackout|power outage/i);
  });

  it("says disruption, internet for an internet kind", () => {
    expect(kindLabel("confirmed", "internet_disruption")).toBe("Disruption, internet");
  });

  it("says power outage only for the electrical kind", () => {
    expect(kindLabel("confirmed", "electrical")).toBe("Power outage");
  });

  it("has no label below confirmed or without a kind", () => {
    expect(kindLabel("none", "electrical")).toBeNull();
    expect(kindLabel("watch", null)).toBeNull();
    expect(kindLabel("confirmed", null)).toBeNull();
  });

  it("has no label at watch, whatever the kind", () => {
    expect(kindLabel("watch", "electrical")).toBeNull();
    expect(kindLabel("watch", "undetermined")).toBeNull();
    expect(kindLabel("watch", "internet_disruption")).toBeNull();
  });
});
