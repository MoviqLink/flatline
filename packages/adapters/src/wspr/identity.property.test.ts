import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  archiveFor,
  baseCallSignArb,
  callSignPairArb,
  decorate,
  liveFor,
  messyCallSignArb,
} from "../test-support/callsign.generators.js";
import type { AdapterResult, HeartbeatWitness } from "../types.js";
import { parseWsprArchive, parseWsprLive } from "./adapter.js";
import { locatorCentre } from "./locator.js";

const RUNS = { numRuns: 100 };

const key = (callSign: string): string => callSign.trim().toUpperCase();

function deviceIds(result: AdapterResult<HeartbeatWitness>): string[] {
  if (!result.ok) throw new Error(`parser failed: ${result.error.code}`);
  return result.witness.devices.map((d) => d.deviceId);
}

const archiveIds = (callSigns: readonly string[]): string[] => {
  const { receivers, reports } = archiveFor(callSigns);
  return deviceIds(parseWsprArchive(receivers, reports));
};

const liveIds = (callSigns: readonly string[]): string[] =>
  deviceIds(parseWsprLive(liveFor(callSigns), "ES"));

const parsers = [
  ["parseWsprArchive", archiveIds],
  ["parseWsprLive", liveIds],
] as const;

describe("WSPR call sign identity (Property 5)", () => {
  for (const [name, ids] of parsers) {
    // Feature: field-witnesses, Property 5: Call sign identity is a pure function of the call sign
    // **Validates: Requirements 7.6, 12.6**
    it(`${name}: same deviceId iff the call signs are equal after trim and upper-case`, () => {
      fc.assert(
        fc.property(callSignPairArb, ([a, b]) => {
          const idA = ids([a]);
          const idB = ids([b]);
          expect(idA).toHaveLength(1);
          expect(idB).toHaveLength(1);
          expect(idA[0]).toBe(key(a));
          expect(idB[0]).toBe(key(b));
          expect(idA[0] === idB[0]).toBe(key(a) === key(b));
        }),
        RUNS,
      );
    });

    // Feature: field-witnesses, Property 5: Call sign identity is a pure function of the call sign
    // **Validates: Requirements 7.6, 12.6**
    it(`${name}: in one payload, devices are exactly the distinct trimmed upper-case call signs`, () => {
      fc.assert(
        fc.property(fc.array(messyCallSignArb, { maxLength: 12 }), (callSigns) => {
          const expected = [...new Set(callSigns.map(key))].sort();
          expect(ids(callSigns)).toEqual(expected);
        }),
        RUNS,
      );
    });
  }
});

describe("WSPR receiver identity across payloads (Property 6)", () => {
  // A set of receivers (distinct after normalisation), each with a messy
  // spelling in payload A and another messy spelling in payload B.
  const sharedReceiversArb = fc
    .uniqueArray(baseCallSignArb, { minLength: 1, maxLength: 8 })
    .chain((bases) =>
      fc.tuple(
        fc.tuple(...bases.map((b) => decorate(b))),
        fc.tuple(...bases.map((b) => decorate(b))),
        fc.constant(bases),
      ),
    );

  // Feature: field-witnesses, Property 6: For all pairs of generated WSPR payloads that share
  // a receiver, the archive and live parsers SHALL give that receiver the same deviceId.
  // **Validates: Requirements 7.6, 12.7**
  it("archive payload and live payload give a shared receiver the same deviceId", () => {
    fc.assert(
      fc.property(sharedReceiversArb, ([archiveSpelling, liveSpelling, bases]) => {
        const fromArchive = archiveIds(archiveSpelling);
        const fromLive = liveIds(liveSpelling);
        expect(fromArchive).toEqual([...bases].sort());
        expect(fromLive).toEqual(fromArchive);
      }),
      RUNS,
    );
  });

  // Feature: field-witnesses, Property 6: For all pairs of generated WSPR payloads that share
  // a receiver, the archive and live parsers SHALL give that receiver the same deviceId.
  // **Validates: Requirements 7.6, 12.7**
  it("two live payloads give a shared receiver the same deviceId", () => {
    fc.assert(
      fc.property(sharedReceiversArb, ([first, second, bases]) => {
        const a = liveIds(first);
        const b = liveIds(second);
        expect(a).toEqual([...bases].sort());
        expect(b).toEqual(a);
      }),
      RUNS,
    );
  });
});

describe("WSPR locator length (Property 7)", () => {
  const RX = "RXTEST";
  const MARKERS = "#~%!";

  const fieldArb = fc.constantFrom(..."ABCDEFGHIJKLMNOPQR");
  const digitArb = fc.constantFrom(..."0123456789");
  const validFourArb: fc.Arbitrary<string> = fc
    .tuple(fieldArb, fieldArb, digitArb, digitArb, fc.boolean())
    .map(([a, b, c, d, lower]) => {
      const text = `${a}${b}${c}${d}`;
      return lower ? text.toLowerCase() : text;
    });

  // A distinctive suffix: a marker character that no output field can hold,
  // then lower-case letters or digits. The suffix gives a locator of six to
  // eight characters (or five to eight for a short one).
  const suffixArb: fc.Arbitrary<string> = fc
    .tuple(
      fc.constantFrom(...MARKERS),
      fc.array(fc.constantFrom(..."abcdefghijklmnopqrstuvwx0123456789"), {
        minLength: 1,
        maxLength: 4,
      }),
    )
    .map(([marker, rest]) => `${marker}${rest.join("")}`);

  // Garbage with no upper-case letters and no marker, so it cannot collide
  // with the call sign or any other output text.
  const garbageArb: fc.Arbitrary<string> = fc
    .array(fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz0123456789-_."), { maxLength: 12 })
    .map((chars) => chars.join(""));

  const locatorArb: fc.Arbitrary<string> = fc.oneof(
    validFourArb,
    fc.tuple(validFourArb, suffixArb).map(([four, suffix]) => `${four}${suffix}`),
    fc.tuple(validFourArb, suffixArb).map(([four, suffix]) => `${four.slice(0, 2)}${suffix}`),
    garbageArb,
    fc.constant(""),
  );

  const parseArchive = (loc: string) =>
    parseWsprArchive([{ rx: RX, loc, country: "ES" }], [{ rx: RX, timestamp: 1_000 }]);

  const parseLive = (loc: string) =>
    parseWsprLive(
      {
        meta: [
          { name: "t", type: "UInt32" },
          { name: "rx_sign", type: "String" },
          { name: "loc", type: "String" },
          { name: "n", type: "UInt64" },
        ],
        data: [[1_000, RX, loc, 3]],
      },
      "ES",
    );

  function expectCoarse(result: AdapterResult<HeartbeatWitness>, loc: string, fourOnly: boolean) {
    if (!result.ok) throw new Error(`parser failed: ${result.error.code}`);
    const four = loc.slice(0, 4);
    const expected = locatorCentre(fourOnly ? loc : four);
    for (const d of result.witness.devices) {
      expect(d.lat).toBe(expected === null ? null : expected.lat);
      expect(d.lon).toBe(expected === null ? null : expected.lon);
    }
    const text = JSON.stringify(result);
    for (const marker of MARKERS) expect(text).not.toContain(marker);
    if (loc.length > 4) {
      expect(text).not.toContain(loc);
      expect(text).not.toContain(loc.slice(0, 5));
    }
  }

  // Feature: field-witnesses, Property 7: No locator longer than four characters reaches
  // the output of parseWsprArchive; a position is never finer than a four-character locator.
  // **Validates: Requirements 7.8, 13.3, 12.8**
  it("parseWsprArchive: no locator longer than four characters reaches the output", () => {
    fc.assert(
      fc.property(locatorArb, (loc) => {
        expectCoarse(parseArchive(loc), loc, true);
      }),
      RUNS,
    );
  });

  // Feature: field-witnesses, Property 7: No locator longer than four characters reaches
  // the output of parseWsprLive; a position is never finer than a four-character locator.
  // **Validates: Requirements 7.8, 13.3, 12.8**
  it("parseWsprLive: no locator longer than four characters reaches the output", () => {
    fc.assert(
      fc.property(locatorArb, (loc) => {
        expectCoarse(parseLive(loc), loc, false);
      }),
      RUNS,
    );
  });
});
