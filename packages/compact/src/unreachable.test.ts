import { describe, expect, it } from "vitest";
import { LINE_SETTINGS } from "./settings.js";
import { encodeCachedAnswerLine, encodeUnreachableLine, encodeWaitLine } from "./unreachable.js";

const MAX = LINE_SETTINGS.shortLineMaxBytes.value;
const bytes = (s: string): number => new TextEncoder().encode(s).length;
const NO_FIGURE = /\b(NONE|WATCH|CONFIRMED)\b|\b[PDI]\d|\bKIND=|NOWITNESS/;

describe("unreachable lines", () => {
  it("says there is no cached answer when the age is null", () => {
    expect(encodeUnreachableLine(null)).toBe("FL1 UNREACHABLE NOCACHE");
  });

  it("states the age of the last answer in minutes", () => {
    expect(encodeUnreachableLine(42)).toBe("FL1 UNREACHABLE AGE=42M");
  });

  it("uses NOCACHE for an age that is not a usable number", () => {
    expect(encodeUnreachableLine(Number.NaN)).toBe("FL1 UNREACHABLE NOCACHE");
    expect(encodeUnreachableLine(-3)).toBe("FL1 UNREACHABLE NOCACHE");
  });

  it("puts the age before a cached answer and leaves the answer unchanged", () => {
    const line = "FL1 ES 20250428T1035Z CONFIRMED EL P0.93 D0.15 I0.11-0.19";
    expect(encodeCachedAnswerLine(line, 12)).toBe(`AGE=12M ${line}`);
  });

  it("does not repeat a cached answer when the age is unusable", () => {
    expect(encodeCachedAnswerLine("FL1 ES 20250428T1035Z NONE P0.00", Number.NaN)).toBe(
      "FL1 UNREACHABLE NOCACHE",
    );
  });

  it("writes the wait line with the seconds rounded up", () => {
    expect(encodeWaitLine(400)).toBe("FL1 WAIT 400S");
    expect(encodeWaitLine(399.2)).toBe("FL1 WAIT 400S");
    expect(encodeWaitLine(Number.NaN)).toBe("FL1 WAIT 0S");
  });

  it("keeps every fixed reply within the short limit and states no level or figure", () => {
    const lines = [
      encodeUnreachableLine(null),
      encodeUnreachableLine(Number.MAX_SAFE_INTEGER),
      encodeUnreachableLine(0),
      encodeWaitLine(Number.MAX_SAFE_INTEGER),
      encodeWaitLine(1),
    ];
    for (const line of lines) {
      expect(bytes(line)).toBeLessThanOrEqual(MAX);
      expect(line).not.toMatch(NO_FIGURE);
    }
  });
});
