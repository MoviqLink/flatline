// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readSource } from "./read-source";
import { contrastRatio } from "./contrast";
import { TEXT_PAIRS } from "./pairs";
import { TOKENS } from "./tokens";

const css = readSource("tokens.css");

function cssValue(name: string): string | undefined {
  const m = new RegExp(`${name}:\\s*([^;]+);`).exec(css);
  return m?.[1]?.trim();
}

describe("tokens.css", () => {
  for (const [name, hex] of Object.entries(TOKENS)) {
    it(`${name} equals tokens.ts`, () => {
      expect(cssValue(name)?.toLowerCase()).toBe(hex.toLowerCase());
    });
  }

  it("declares fonts and the scale", () => {
    expect(cssValue("--font-sans")).toContain("IBM Plex Sans");
    expect(cssValue("--font-mono")).toContain("IBM Plex Mono");
    expect(cssValue("--font-display")).toContain("Barlow Condensed");
    const names = ["label", "body", "zone", "headline", "title", "hero", "level"];
    expect(names.map((n) => cssValue(`--size-${n}`))).toEqual([
      "14px",
      "18px",
      "22px",
      "36px",
      "56px",
      "72px",
      "96px",
    ]);
  });
});

describe("generation legend", () => {
  const fuels = [
    "--nuclear",
    "--gas",
    "--coal",
    "--hydro",
    "--wind",
    "--solar",
    "--biomass",
    "--other",
  ] as const;
  it("uses eight distinct swatches with at least 3:1 contrast against the card and the track", () => {
    expect(new Set(fuels.map((f) => TOKENS[f])).size).toBe(fuels.length);
    for (const fuel of fuels)
      for (const bg of ["--card", "--track"] as const)
        expect(contrastRatio(TOKENS[fuel], TOKENS[bg])).toBeGreaterThanOrEqual(3);
  });
});

describe("text pairs", () => {
  for (const [text, bg] of TEXT_PAIRS) {
    it(`${text} on ${bg} is at least 4.5:1`, () => {
      expect(contrastRatio(TOKENS[text], TOKENS[bg])).toBeGreaterThanOrEqual(4.5);
    });
  }
});
