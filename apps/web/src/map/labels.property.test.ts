import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FAKE_COUNTRIES } from "./fake-map.js";
import { visibleLabels, type LabelBox } from "./labels.js";
import { boundsOfZones, FIT_OPTIONS } from "./view.js";
import { MAX_ZOOM } from "./zone-state.js";

const box = fc.record({
  id: fc.stringMatching(/^[A-Z]{2}$/),
  x: fc.integer({ min: 0, max: 400 }),
  y: fc.integer({ min: 0, max: 300 }),
  w: fc.integer({ min: 10, max: 120 }),
  h: fc.constant(20),
  rank: fc.integer({ min: 0, max: 2 }),
});
const overlap = (a: LabelBox, b: LabelBox) =>
  Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;

describe("visibleLabels", () => {
  // Property 6: Label collision
  it("keeps boxes that never overlap, and drops one only for a kept box of equal or higher rank", () => {
    fc.assert(
      fc.property(fc.uniqueArray(box, { selector: (b) => b.id, maxLength: 12 }), (boxes) => {
        const kept = visibleLabels(boxes);
        for (const a of kept) for (const b of kept) if (a !== b) expect(overlap(a, b)).toBe(false);
        for (const d of boxes.filter((b) => !kept.includes(b))) {
          expect(kept.some((k) => overlap(k, d) && k.rank >= d.rank)).toBe(true);
        }
      }),
    );
  });
  it("shows the confirmed name where two collide", () => {
    const a = { id: "ES", x: 10, y: 10, w: 60, h: 20, rank: 0 };
    const b = { id: "PT", x: 20, y: 12, w: 60, h: 20, rank: 2 };
    expect(visibleLabels([a, b]).map((k) => k.id)).toEqual(["PT"]);
  });
});

describe("view", () => {
  it("fits the main land of the zones, padded and never closer than the zoom cap", () => {
    expect(boundsOfZones(FAKE_COUNTRIES, ["ES", "PT"])).toEqual([
      [-10, 36],
      [-4, 41],
    ]);
    expect(boundsOfZones(FAKE_COUNTRIES, ["XZ"])).toBeNull();
    expect(FIT_OPTIONS.maxZoom).toBe(MAX_ZOOM);
    expect(FIT_OPTIONS.padding).toBeGreaterThan(0);
  });
});
