// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readSource } from "./read-source";

const sources: Record<string, string> = {
  "./base.css": readSource("base.css"),
  "./tokens.css": readSource("tokens.css"),
  "./fonts.ts": readSource("fonts.ts"),
};
const read = (f: string): string => sources[f] ?? "";
const files = ["./base.css", "./tokens.css"];

describe("base.css", () => {
  for (const f of files) {
    const css = read(f);
    it(`${f} has no gradient, shadow, backdrop filter, animation or remote import`, () => {
      expect(css).not.toMatch(
        /gradient|box-shadow|text-shadow|backdrop-filter|animation|@import|url\(\s*["']?https?:/i,
      );
    });
    it(`${f} has no font size above 32 px`, () => {
      for (const m of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) {
        expect(Number(m[1])).toBeLessThanOrEqual(32);
      }
    });
  }

  it("removes transitions for reduced motion", () => {
    const css = read("./base.css");
    expect(css).toContain('[data-reduced-motion="true"] *');
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce[\s\S]*transition:\s*none/);
  });

  it("sets tabular figures and 44 px coarse targets and a hatch class", () => {
    const css = read("./base.css");
    expect(css).toContain("tabular-nums");
    expect(css).toMatch(/pointer:\s*coarse[\s\S]*44px/);
    expect(css).toContain(".hatched");
  });

  it("fonts.ts imports only self-hosted packages", () => {
    const ts = read("./fonts.ts");
    expect([...ts.matchAll(/^import "([^"]+)"/gm)].map((m) => m[1])).toEqual([
      "@fontsource/ibm-plex-sans/400.css",
      "@fontsource/ibm-plex-sans/600.css",
      "@fontsource/ibm-plex-mono/400.css",
      "@fontsource/barlow-condensed/500.css",
      "@fontsource/barlow-condensed/600.css",
    ]);
  });
});
