import fc from "fast-check";
import { describe, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import type { DetectorSettings } from "../types/settings.js";
import { countHeartbeat, type HeartbeatDevice } from "./heartbeat-silence.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings: DetectorSettings = { ...loaded.value, cadenceFloor: { test: 120 } };

const tEval = 1_000_000;
const gapArb = fc.integer({ min: 1, max: 900 });
const deviceArb = (minGaps: number, maxGaps: number) =>
  fc
    .record({
      gaps: fc.array(gapArb, { minLength: minGaps, maxLength: maxGaps }),
      since: fc.integer({ min: 0, max: 20_000 }),
    })
    .map(({ gaps, since }): HeartbeatDevice => ({
      state: { last: tEval - since, gaps },
      source: "test",
    }));

describe("heartbeat properties", () => {
  // Feature: detection-engine, Property 17: devices with fewer than four gaps are excluded
  it("Property 17: devices with fewer than four gaps change neither n nor k", () => {
    // **Validates: Requirements 27.17, 13.7**
    fc.assert(
      fc.property(
        fc.array(deviceArb(4, 8), { maxLength: 20 }),
        fc.array(deviceArb(0, 3), { maxLength: 20 }),
        (known, short) => {
          const base = countHeartbeat(known, tEval, settings);
          const mixed = countHeartbeat([...known, ...short], tEval, settings);
          return mixed.n === base.n && mixed.k === base.k && mixed.excluded === short.length;
        },
      ),
    );
  });
});
