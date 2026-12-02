import { describe, expect, it } from "vitest";
import { LINE_SETTINGS } from "./settings.js";
import { QUERY_WORDS, TOKENS, TOKEN_LIST } from "./tokens.js";

const KIND_TOKENS = new Set<string>([TOKENS.kindElectrical.token, TOKENS.codeElectrical.token]);

describe("token list", () => {
  it("has no two equal tokens, across tokens and query words", () => {
    const all = [...TOKEN_LIST, ...QUERY_WORDS].map((e) => e.token);
    expect(new Set(all).size).toBe(all.length);
  });

  it("starts no Kind_Code and not the Recovery_Token with a mark prefix", () => {
    const codes = [
      TOKENS.codeElectrical,
      TOKENS.codeInternet,
      TOKENS.codeUndetermined,
      TOKENS.easing,
    ];
    for (const { token } of codes) {
      for (const prefix of ["REC", "SIM", "PRV"]) expect(token.startsWith(prefix)).toBe(false);
    }
  });

  it("gives every entry a label and a meaning", () => {
    for (const e of [...TOKEN_LIST, ...QUERY_WORDS]) {
      expect(e.token.length).toBeGreaterThan(0);
      expect(e.label.length).toBeGreaterThan(0);
      expect(e.meaning.length).toBeGreaterThan(0);
    }
  });

  it("uses 'power outage' and 'blackout' only for the electrical kind", () => {
    for (const e of [...TOKEN_LIST, ...QUERY_WORDS]) {
      if (KIND_TOKENS.has(e.token)) continue;
      expect(`${e.token} ${e.label} ${e.meaning}`).not.toMatch(/power outage|blackout/i);
    }
  });
});

describe("line settings", () => {
  it("states a kind and a meaning for every setting", () => {
    for (const s of Object.values(LINE_SETTINGS)) {
      expect(["assumption", "derived", "measured"]).toContain(s.kind);
      expect(s.meaning.length).toBeGreaterThan(0);
    }
  });
});
