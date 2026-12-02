import fc from "fast-check";
import { describe, it } from "vitest";

import type { Observation } from "./types/witness.js";
import type { ZoneResult } from "./types/zone-result.js";
import {
  ATLAS,
  BIN0,
  GRID,
  IODA,
  ROUTING,
  WITNESSES,
  ZONE,
  deviceObs,
  historyState,
  levelObs,
  levelSpread,
  run,
} from "./zone-update.testkit.js";
import type { ZoneEngineState, ZoneWitness } from "./zone-update.js";

const T = 300;
const SPREAD = levelSpread(1000);
const row = fc.record({
  k: fc.integer({ min: 0, max: 100 }),
  ioda: fc.double({ min: -30, max: 3, noNaN: true }),
  grid: fc.double({ min: -30, max: 3, noNaN: true }),
  ratio: fc.option(fc.double({ min: 0, max: 1.2, noNaN: true }), { nil: null }),
});
const rowsArb = fc.array(row, { minLength: 1, maxLength: 5 });
type Row = { k: number; ioda: number; grid: number; ratio: number | null };

const EXTRA: ZoneWitness = {
  family: "extra",
  block: "extra",
  detects: true,
  feedsAttribution: false,
  sourceIds: ["x"],
  maxAgeSeconds: 900,
  creditLine: "Credit extra",
  type: "device",
};

function observations(r: Row, bin: number): Observation[] {
  const obs: Observation[] = [
    deviceObs(ATLAS.family, bin, 100, r.k),
    levelObs(IODA.family, "ping", bin, 5000 + r.ioda * SPREAD),
    levelObs(GRID.family, "Load", bin, 1000 + r.grid * SPREAD),
  ];
  if (r.ratio !== null)
    obs.push({ kind: "routes", family: ROUTING.family, zone: ZONE, bin, ratio: r.ratio });
  return obs;
}

/** Play the rows through the engine from a state with history; returns the results and the last state. */
function play(
  rows: readonly Row[],
  opts: {
    descriptors?: readonly ZoneWitness[];
    extra?: (bin: number, i: number) => Observation[];
    unreachable?: string[];
    mix?: (xs: Observation[], i: number) => Observation[];
  } = {},
): { results: ZoneResult[]; state: ZoneEngineState } {
  let state: ZoneEngineState = historyState();
  const results: ZoneResult[] = [];
  rows.forEach((r, i) => {
    const bin = BIN0 + i * T;
    const obs = [...observations(r, bin), ...(opts.extra?.(bin, i) ?? [])];
    const v = run(state, bin, opts.mix?.(obs, i) ?? obs, {
      descriptors: opts.descriptors ?? WITNESSES,
      ...(opts.unreachable === undefined ? {} : { unreachable: opts.unreachable }),
    });
    state = v.state;
    results.push(v.result);
  });
  return { results, state };
}

const json = (x: unknown): string => JSON.stringify(x);
const detection = (r: ZoneResult): unknown => [
  r.pOutage,
  r.level,
  r.alert,
  r.episode,
  r.fusedDarkShare,
  r.fusedDarkShareInterval,
  r.supportingBlocks,
  r.supportingFamilies,
  r.kind,
  r.attribution,
  r.familyDarkShares,
];

/** A deterministic permutation, so a counterexample can be replayed. */
function permute<T>(xs: readonly T[], seed: number): T[] {
  return xs
    .map((x, i) => [Math.imul((i + 1) * 2654435761, seed | 1) >>> 0, x] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, x]) => x);
}

describe("zone update properties", () => {
  // Feature: detection-engine, Property 4: Determinism
  it("Property 4: the same inputs give the same output bit for bit", () => {
    // **Validates: Requirements 24.1, 27.4**
    fc.assert(
      fc.property(rowsArb, (rows) => {
        const a = play(rows);
        const b = play(rows);
        if (json(a) !== json(b)) throw new Error("outputs differ");
      }),
      { numRuns: 60 },
    );
  });

  // Feature: detection-engine, Property 3: Order independence
  it("Property 3: the order of witnesses and observations inside a bin changes nothing", () => {
    // **Validates: Requirements 27.3**
    fc.assert(
      fc.property(rowsArb, fc.integer({ min: 1, max: 2 ** 30 }), (rows, seed) => {
        const a = play(rows).results;
        const b = play(rows, {
          descriptors: permute(WITNESSES, seed),
          mix: (xs, i) => permute(xs, seed + i),
        }).results;
        if (json(a) !== json(b)) throw new Error("results differ under a permutation");
      }),
      { numRuns: 60 },
    );
  });

  // Feature: detection-engine, Property 6: Stale or unreachable contributes zero
  it("Property 6: an unreachable or never-reporting witness contributes nothing", () => {
    // **Validates: Requirements 12.2, 12.3, 27.6**
    const extraRow = fc.record({ n: fc.integer({ min: 0, max: 200 }), k: fc.nat(200) });
    fc.assert(
      fc.property(
        rowsArb,
        fc.array(extraRow, { minLength: 5, maxLength: 5 }),
        fc.boolean(),
        (rows, extras, dead) => {
          const base = play(rows).results;
          const withExtra = play(rows, {
            descriptors: [...WITNESSES, EXTRA],
            ...(dead ? { unreachable: ["extra"] } : {}),
            extra: (bin, i) => {
              const e = extras[i];
              return dead && e !== undefined
                ? [deviceObs("extra", bin, e.n, Math.min(e.k, e.n))]
                : [];
            },
          }).results;
          const strip = (r: ZoneResult): string =>
            json({ ...r, witnesses: null, creditLines: null });
          if (base.map(strip).join("|") !== withExtra.map(strip).join("|"))
            throw new Error("extra family changed the result");
          const listed = withExtra.every((r) =>
            (dead ? r.witnesses.unreachable : r.witnesses.stale).includes("extra"),
          );
          if (!listed) throw new Error("extra family not listed");
        },
      ),
      { numRuns: 60 },
    );
  });

  // Feature: detection-engine, Property 15: Non-detecting Families leave detection outputs unchanged
  it("Property 15: a family that does not detect leaves every detection output unchanged", () => {
    // **Validates: Requirements 27.15**
    const quiet: ZoneWitness = { ...EXTRA, detects: false };
    const extraRows = fc.array(fc.record({ n: fc.integer({ min: 1, max: 200 }), k: fc.nat(200) }), {
      minLength: 5,
      maxLength: 5,
    });
    fc.assert(
      fc.property(rowsArb, extraRows, extraRows, (rows, xs, ys) => {
        const feed =
          (src: { n: number; k: number }[]) =>
          (bin: number, i: number): Observation[] => {
            const e = src[i];
            return e === undefined ? [] : [deviceObs("extra", bin, e.n, Math.min(e.k, e.n))];
          };
        const a = play(rows, { descriptors: [...WITNESSES, quiet], extra: feed(xs) }).results;
        const b = play(rows, { descriptors: [...WITNESSES, quiet], extra: feed(ys) }).results;
        const none = play(rows).results;
        if (json(a.map(detection)) !== json(b.map(detection)))
          throw new Error("detection output moved");
        if (json(a.map(detection)) !== json(none.map(detection)))
          throw new Error("differs from absent");
      }),
      { numRuns: 60 },
    );
  });
});
