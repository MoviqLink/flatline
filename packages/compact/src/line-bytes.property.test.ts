import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { encodeLine } from "./encode-line.js";
import { origins, sizes, validResults } from "./test-support/arbitraries.js";
import { LINE_SETTINGS } from "./settings.js";

const utf8 = (s: string): number => new TextEncoder().encode(s).length;

describe("byte bound", () => {
  // Feature: field-kit, Property 2: Every encoded line fits its limit in UTF-8 bytes
  it("never exceeds the limit of its size, measured in UTF-8 bytes", () => {
    fc.assert(
      fc.property(validResults, sizes, origins, (r, size, origin) => {
        const encoded = encodeLine(r, size, { origin });
        expect(encoded.ok).toBe(true);
        if (!encoded.ok) return;
        const max = LINE_SETTINGS[size === "long" ? "longLineMaxBytes" : "shortLineMaxBytes"].value;
        expect(utf8(encoded.line)).toBeLessThanOrEqual(max);
      }),
      { numRuns: 1000 },
    );
  });
});
