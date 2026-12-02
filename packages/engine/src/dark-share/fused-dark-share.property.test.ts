import fc from "fast-check";
import { describe, it } from "vitest";

import { loadSettings } from "../settings/settings.js";
import { combineBlock, fuseDarkShare } from "./fused-dark-share.js";
import type { FusionFamily } from "./fused-dark-share.js";

const loaded = loadSettings();
if (!loaded.ok) throw new Error("settings do not load");
const settings = loaded.value;

const momentsArb = fc.record({
  mean: fc.double({ min: 0.001, max: 0.999, noNaN: true }),
  variance: fc.double({ min: 1e-4, max: 0.05, noNaN: true }),
});

const familiesArb = fc
  .array(fc.tuple(momentsArb, fc.integer({ min: 0, max: 3 })), { minLength: 1, maxLength: 8 })
  .map((rows): FusionFamily[] =>
    rows.map(([m, block], i) => ({
      family: `f${i}`,
      block: `b${block}`,
      detecting: true,
      ...m,
    })),
  );

function fused(input: readonly FusionFamily[]) {
  const r = fuseDarkShare(input, settings);
  if (!r.ok || r.value === null) throw new Error("no fused estimate");
  return r.value;
}

describe("fused dark share properties", () => {
  // Feature: detection-engine, Property 8: fused estimate within the family range
  it("Property 8: the fused mean lies between the smallest and largest family mean", () => {
    // **Validates: Requirements 20.9**
    fc.assert(
      fc.property(familiesArb, (families) => {
        const f = fused(families);
        const means = families.map((x) => x.mean);
        return (
          f.mean >= Math.min(...means) &&
          f.mean <= Math.max(...means) &&
          f.interval.lower <= f.mean &&
          f.mean <= f.interval.upper &&
          f.interval.lower >= 0 &&
          f.interval.upper <= 1
        );
      }),
    );
  });

  // Feature: detection-engine, Property 9: block variance floor, information adds
  it("Property 9: a block is never narrower than its best family, and a new block never raises the variance", () => {
    // **Validates: Requirements 20.3, 20.4**
    fc.assert(
      fc.property(
        fc.array(momentsArb, { minLength: 1, maxLength: 6 }),
        momentsArb,
        (members, extra) => {
          const block = combineBlock(members);
          const best = Math.min(...members.map((m) => m.variance));
          const floorHolds = block.variance >= best * (1 - 1e-12);
          const one = members.map((m, i): FusionFamily => ({
            family: `f${i}`,
            block: "b",
            detecting: true,
            ...m,
          }));
          const more: FusionFamily[] = [
            ...one,
            { family: "x", block: "other", detecting: true, ...extra },
          ];
          return floorHolds && fused(more).variance <= fused(one).variance * (1 + 1e-12);
        },
      ),
    );
  });

  // Feature: detection-engine, Property 24 (second half): one family, no noise
  it("Property 24: with one family the fusion returns that family's own measurement", () => {
    // **Validates: Requirements 20.8**
    fc.assert(
      fc.property(momentsArb, (m) => {
        const f = fused([{ family: "a", block: "b", detecting: true, ...m }]);
        return f.mean === m.mean && f.variance === m.variance;
      }),
    );
  });
});
