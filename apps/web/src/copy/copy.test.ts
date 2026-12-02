import { describe, expect, it } from "vitest";
import * as copy from "./copy.js";
import { findForbiddenWords } from "./word-rule.js";

describe("copy constants", () => {
  const entries = Object.entries(copy);
  it("exports strings only", () => {
    for (const [, v] of entries) expect(typeof v).toBe("string");
  });
  it("holds no forbidden word, digit or exclamation mark", () => {
    for (const [name, v] of entries) {
      expect(findForbiddenWords(v as string), name).toEqual([]);
      expect(v as string, name).not.toMatch(/\d|!/);
    }
  });
  it("holds the empty-state strings", () => {
    expect(copy.NO_REPLAY_BUILT).toBe("No replay has been built yet");
    expect(copy.NO_SCOREBOARD_BUILT).toBe("No scoreboard has been built yet");
    expect(copy.LEGEND_LINE).toBe("Zones with no outline are not in this replay");
  });
});
