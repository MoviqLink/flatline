import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { iberiaTestBundle as bundle } from "../test-support/iberia-test-bundle.js";
import {
  buildRailSnapshot,
  hatchedText,
  levelWord,
  orderRail,
  type RailSnapshot,
} from "./order.js";

const RANK = { confirmed: 0, watch: 1, none: 2 } as const;
const EMPTY = { points: [], summary: "" };

const levelArb = fc.constantFrom("none", "watch", "confirmed" as const);
const codeArb = fc.stringMatching(/^[A-Z]{2}$/);

const snapArb = (zone: string): fc.Arbitrary<RailSnapshot> =>
  fc.oneof(
    fc
      .record({
        level: levelArb,
        // few distinct values so that ties on probability happen
        probability: fc.constantFrom(0, 0.25, 0.5, 0.93, 1),
      })
      .map(({ level, probability }): RailSnapshot => ({
        zone,
        hatched: false,
        level,
        probability,
        word: levelWord(level),
        trace: EMPTY,
      })),
    fc.constantFrom("No witnesses here", "No data", null).map((note): RailSnapshot => ({
      zone,
      hatched: true,
      level: null,
      probability: null,
      word: hatchedText(note),
      trace: EMPTY,
    })),
  );

const snapshotsArb = fc
  .uniqueArray(codeArb, { minLength: 0, maxLength: 12 })
  .chain((codes) => fc.tuple(...codes.map(snapArb)));

describe("Property 6: rail order (ordering clause)", () => {
  /** **Validates: Requirements 9.1, 9.2** */
  it("is the same for any permutation of the input", () => {
    fc.assert(
      fc.property(
        snapshotsArb,
        fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { maxLength: 12 }),
        (snaps, keys) => {
          const shuffled = snaps
            .map((s, i) => ({ s, k: keys[i] ?? 0 }))
            .sort((a, b) => a.k - b.k)
            .map((x) => x.s);
          expect(orderRail(shuffled)).toEqual(orderRail(snaps));
        },
      ),
      { numRuns: 200 },
    );
  });

  /** **Validates: Requirements 9.1, 9.2** */
  it("obeys level, descending probability, zone code, then hatched zones by code", () => {
    fc.assert(
      fc.property(snapshotsArb, (snaps) => {
        const out = orderRail(snaps);
        expect(out).toHaveLength(snaps.length);
        const firstHatched = out.findIndex((s) => s.hatched);
        if (firstHatched >= 0) expect(out.slice(firstHatched).every((s) => s.hatched)).toBe(true);
        for (let i = 1; i < out.length; i++) {
          const a = out[i - 1] as RailSnapshot;
          const b = out[i] as RailSnapshot;
          if (a.hatched) {
            expect(b.hatched).toBe(true);
            expect(a.zone < b.zone).toBe(true);
          } else if (!b.hatched) {
            const la = RANK[a.level as keyof typeof RANK];
            const lb = RANK[b.level as keyof typeof RANK];
            if (la === lb) {
              const pa = a.probability as number;
              const pb = b.probability as number;
              expect(pa >= pb).toBe(true);
              if (pa === pb) expect(a.zone < b.zone).toBe(true);
            } else expect(la < lb).toBe(true);
          }
        }
      }),
      { numRuns: 200 },
    );
  });

  /** **Validates: Requirements 9.1, 9.2** */
  it("shows hatched zones with no level, probability, trace or Quiet, for every bin of a bundle", () => {
    fc.assert(
      fc.property(fc.constantFrom(...bundle.bins), fc.integer({ min: 0, max: 3 }), (bin, shift) => {
        const snaps = buildRailSnapshot(bundle, bin + shift * 17);
        const out = orderRail(snaps);
        expect(out.map((s) => s.zone).sort()).toEqual([...bundle.zones].sort());
        const hatchedRows = out.filter((s) => s.hatched);
        for (const h of hatchedRows) {
          expect(h.level).toBeNull();
          expect(h.probability).toBeNull();
          expect(h.trace.points).toEqual([]);
          expect(["No witnesses here", "No data"]).toContain(h.word);
          expect(h.word).not.toBe("Quiet");
        }
        const start = out.length - hatchedRows.length;
        expect(out.slice(start).every((s) => s.hatched)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
