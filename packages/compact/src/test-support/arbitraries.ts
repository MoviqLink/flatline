import type { Kind, Level, ZoneResult } from "@flatline/engine";
import fc from "fast-check";
import type { LineFields, Size } from "../fields.js";
import type { Origin } from "../lookup.js";
import { fact, makeResult } from "./zone-result-fixture.js";

export const origins: fc.Arbitrary<Origin> = fc.constantFrom("live", "recorded", "simulation");
export const sizes: fc.Arbitrary<Size> = fc.constantFrom("long", "short");

const upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const alnum = [...upper, ..."0123456789".split("")];
const letters2 = fc
  .array(fc.constantFrom(...upper), { minLength: 2, maxLength: 2 })
  .map((a) => a.join(""));
const suffix = fc
  .array(fc.constantFrom(...alnum), { minLength: 1, maxLength: 3 })
  .map((a) => a.join(""));

/** Country codes and cell codes, with the longest shape `XX-999` always likely. */
export const zones: fc.Arbitrary<string> = fc.oneof(
  fc.constant("XX-999"),
  letters2,
  fc.tuple(letters2, suffix).map(([c, s]) => `${c}-${s}`),
);

const unit = fc.double({ min: 0, max: 1, noNaN: true });
const bins = fc.integer({ min: 0, max: 4_102_444_800 });
const levels: fc.Arbitrary<Level> = fc.constantFrom("none", "watch", "confirmed");
const kinds: fc.Arbitrary<Kind | null> = fc.constantFrom(
  null,
  "electrical",
  "internet_disruption",
  "undetermined",
);

/** Any valid, non-hindsight ZoneResult. Every shape that matters to a line is likely. */
export const validResults: fc.Arbitrary<ZoneResult> = fc
  .record({
    zone: zones,
    bin: bins,
    p: unit,
    level: levels,
    kind: kinds,
    provisional: fc.boolean(),
    open: fc.boolean(),
    openedAt: bins,
    recovering: fc.boolean(),
    dark: unit,
    bounds: fc.tuple(unit, unit),
    unbounded: fc.boolean(),
    noWitness: fc.boolean(),
    blocks: fc.integer({ min: 0, max: 12 }),
  })
  .map((g) => {
    const [a, b] = g.bounds[0] <= g.bounds[1] ? g.bounds : [g.bounds[1], g.bounds[0]];
    return makeResult({
      zone: g.zone,
      bin: g.bin,
      pOutage: fact(g.p, "probability"),
      level: g.level,
      kind: g.kind,
      provisional: g.provisional,
      episode: {
        open: g.open,
        openedAt: g.open ? g.openedAt : null,
        recovering: g.open && g.recovering,
      },
      fusedDarkShare: fact(g.dark),
      fusedDarkShareInterval: {
        lower: g.unbounded ? null : fact(a),
        upper: fact(b),
        intervalWidened: false,
        fullRangeNoBetaFit: false,
      },
      note: g.noWitness ? "No witnesses here" : null,
      supportingBlocks: Array.from({ length: g.blocks }, (_, i) => `block-${i}`),
    });
  });

/** A valid result with one number made not finite or pushed out of its unit range. */
export const invalidNumberResults: fc.Arbitrary<ZoneResult> = fc
  .tuple(validResults, fc.constantFrom(Number.NaN, Infinity, -Infinity, -0.5, 1.5))
  .map(([r, x]) => ({ ...r, pOutage: fact(x, "probability"), note: null }));

/** Strings shaped like a call sign or a device id. */
export const identifierLike: fc.Arbitrary<string> = fc.oneof(
  fc.stringMatching(/^[A-Z]{1,2}[0-9][A-Z]{2,3}$/),
  fc.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}$/),
);

/** Line fields as a decoder returns them. */
export const lineFields: fc.Arbitrary<LineFields> = fc
  .tuple(validResults, sizes, origins)
  .map(([r, , origin]) => ({
    formatVersion: 1,
    origin,
    provisional: r.provisional,
    zone: r.zone,
    bin: Math.floor(r.bin / 60) * 60,
    level: r.level,
    kind: r.level === "confirmed" ? r.kind : null,
    pOutage: Number(r.pOutage.value.toFixed(2)),
    darkShare: r.note === null ? Number(r.fusedDarkShare.value.toFixed(2)) : null,
    noWitness: r.note !== null,
    intervalLower: null,
    intervalUpper: r.note === null ? Number(r.fusedDarkShareInterval.upper.value.toFixed(2)) : null,
    supportingBlocks: r.supportingBlocks.length,
    since: null,
    recovering: r.episode.recovering,
  }));
