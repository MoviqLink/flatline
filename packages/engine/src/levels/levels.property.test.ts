import fc from "fast-check";
import { describe, it } from "vitest";

import { onsetCap, onsetStatistic } from "../onset/cusum.js";
import type { FamilyOnsetInput } from "../onset/cusum.js";
import { loadSettings } from "../settings/settings.js";
import type { Kind, Level } from "../types/zone-result.js";
import { computeLevel, kindLabel, levelRank } from "./levels.js";
import { magnitude } from "./magnitude.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;
const cap = onsetCap(settings);

const familyArb = fc.record({
  family: fc.string({ minLength: 1, maxLength: 3 }),
  block: fc.constantFrom("atlas", "ioda", "grid", "radio"),
  state: fc.record({
    cusum: fc.double({ min: 0, max: cap, noNaN: true }),
    lastZeroBin: fc.option(fc.integer({ min: 0, max: 1000 }), { nil: null }),
  }),
  devicesExpected: fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 5000 })),
});

function levelOf(families: readonly FamilyOnsetInput[]): Level {
  const stat = onsetStatistic(families);
  return computeLevel({ zoneStatistic: stat.zone, blockStatistics: stat.blocks }, settings).level;
}

describe("level properties", () => {
  // Feature: detection-engine, Property 5: A normal witness never raises the level
  it("Property 5: adding a normal witness never raises the level", () => {
    // **Validates: Requirements 27.5**
    fc.assert(
      fc.property(
        fc.array(familyArb, { minLength: 0, maxLength: 6 }),
        fc.constantFrom("atlas", "ioda", "grid", "radio", "new"),
        fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 5000 })),
        (families, block, devicesExpected) => {
          const normal: FamilyOnsetInput = {
            family: "normal",
            block,
            state: { cusum: 0, lastZeroBin: null },
            devicesExpected,
          };
          if (levelRank(levelOf([...families, normal])) > levelRank(levelOf(families))) {
            throw new Error("level rose");
          }
        },
      ),
    );
  });

  // Feature: detection-engine, Property 16: The word "blackout" implies electrical kind
  it('Property 16: "power outage" or "blackout" in a label implies the electrical kind', () => {
    // **Validates: Requirements 27.16, 21.8**
    fc.assert(
      fc.property(
        fc.constantFrom<Level>("none", "watch", "confirmed"),
        fc.constantFrom<Kind | null>("electrical", "internet_disruption", "undetermined", null),
        (level, kind) => {
          const label = kindLabel(level, kind);
          if (label !== null && /power outage|blackout/i.test(label) && kind !== "electrical") {
            throw new Error(`label "${label}" for kind ${String(kind)}`);
          }
        },
      ),
    );
  });

  // Feature: detection-engine, Property 18: Magnitude interval contains the estimate
  it("Property 18: the magnitude interval contains the estimate", () => {
    // **Validates: Requirements 27.18, 22.2**
    const shareArb = fc
      .tuple(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
      )
      .map((t) => [...t].sort((a, b) => a - b) as [number, number, number])
      .filter(([, mid]) => mid > 0);
    fc.assert(
      fc.property(
        shareArb,
        fc.double({ min: 1, max: 1e9, noNaN: true }),
        fc.double({ min: 0.01, max: 1000, noNaN: true }),
        ([lower, share, upper], population, durationHours) => {
          const r = magnitude({ population, share, interval: { lower, upper }, durationHours });
          if (!r.ok || r.value.status !== "estimate") throw new Error("no estimate");
          const { estimate, lower: lo, upper: hi } = r.value;
          if ((lo !== null && lo > estimate) || hi < estimate) throw new Error("outside");
        },
      ),
    );
  });
});
