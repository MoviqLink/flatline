import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  connectionLogArb,
  probeArchiveArb,
  type RawConnectionShape,
} from "../test-support/generators.js";
import { parseConnections, parseProbeArchive } from "./adapter.js";

/** A connection log together with one random permutation of it. */
const logAndPermutationArb: fc.Arbitrary<{
  log: RawConnectionShape[];
  permuted: RawConnectionShape[];
}> = connectionLogArb.chain((log) =>
  fc
    .shuffledSubarray(log, { minLength: log.length, maxLength: log.length })
    .map((permuted) => ({ log, permuted })),
);

describe("Property 2: connection-log order independence", () => {
  // Feature: witness-adapters, Property 2: Connection-log order independence
  // **Validates: Requirements 2.5, 5.10, 10.2**
  it("any permutation of the records gives a deeply equal result, skip report included", () => {
    fc.assert(
      fc.property(probeArchiveArb, logAndPermutationArb, (rawArchive, { log, permuted }) => {
        const archive = parseProbeArchive(rawArchive);
        expect(archive.ok).toBe(true);
        if (!archive.ok) return;
        const original = parseConnections(log, archive.witness);
        const shuffled = parseConnections(permuted, archive.witness);
        expect(shuffled).toEqual(original);
      }),
      { numRuns: 200 },
    );
  });
});
