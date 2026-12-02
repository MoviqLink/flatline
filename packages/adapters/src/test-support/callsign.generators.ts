// Generators for WSPR call signs and the payloads that carry them. Used by
// wspr/identity.property.test.ts. Pure: no network, file system or clock.

import fc from "fast-check";

const CALL_SIGN_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/";

/** A canonical (upper-case, untrimmed-free) call sign of one to eight characters. */
export const baseCallSignArb: fc.Arbitrary<string> = fc
  .array(fc.constantFrom(...CALL_SIGN_CHARS), { minLength: 1, maxLength: 8 })
  .map((chars) => chars.join(""));

const whitespaceArb: fc.Arbitrary<string> = fc
  .array(fc.constantFrom(" ", "\t", "\n"), { maxLength: 3 })
  .map((chars) => chars.join(""));

/** The same call sign with random letter case and random surrounding whitespace. */
export function decorate(base: string): fc.Arbitrary<string> {
  return fc
    .tuple(
      whitespaceArb,
      fc.array(fc.boolean(), { minLength: base.length, maxLength: base.length }),
      whitespaceArb,
    )
    .map(([lead, lowerFlags, trail]) => {
      const body = [...base]
        .map((ch, i) => (lowerFlags[i] === true ? ch.toLowerCase() : ch))
        .join("");
      return `${lead}${body}${trail}`;
    });
}

/** A call sign with mixed case and surrounding whitespace. */
export const messyCallSignArb: fc.Arbitrary<string> = baseCallSignArb.chain(decorate);

/**
 * Two messy call signs. Half the pairs share a base (so they are equal after
 * trimming and upper-casing), the rest are independent or differ by one
 * character.
 */
export const callSignPairArb: fc.Arbitrary<readonly [string, string]> = fc.oneof(
  baseCallSignArb.chain((base) => fc.tuple(decorate(base), decorate(base))),
  fc.tuple(messyCallSignArb, messyCallSignArb),
  baseCallSignArb.chain((base) =>
    fc
      .tuple(fc.constantFrom(...CALL_SIGN_CHARS), fc.nat({ max: base.length }))
      .chain(([ch, at]) => {
        const other = `${base.slice(0, at)}${ch}${base.slice(at)}`;
        return fc.tuple(decorate(base), decorate(other));
      }),
  ),
);

/** Archive-shaped receivers and reports, one report per receiver. */
export function archiveFor(callSigns: readonly string[]): {
  receivers: unknown[];
  reports: unknown[];
} {
  return {
    receivers: callSigns.map((rx) => ({ rx, loc: "IM98", country: "ES" })),
    reports: callSigns.map((rx, i) => ({ rx, timestamp: 1_000 + i })),
  };
}

/** A wspr.live result object with one row per call sign. */
export function liveFor(callSigns: readonly string[]): unknown {
  return {
    meta: [
      { name: "t", type: "UInt32" },
      { name: "rx_sign", type: "String" },
      { name: "loc", type: "String" },
      { name: "n", type: "UInt64" },
    ],
    data: callSigns.map((rx, i) => [1_000 + i, rx, "IM98", 3]),
  };
}
