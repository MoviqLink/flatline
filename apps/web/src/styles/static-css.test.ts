// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string): string => readFileSync(new URL(f, import.meta.url), "utf8");

describe("controls CSS", () => {
  it("makes .button an inline-block, not inline-flex", () => {
    const rule = /\n\.button\s*\{([^}]*)\}/.exec(read("./chip.css"))?.[1] ?? "";
    expect(rule).toContain("display: inline-block");
    expect(rule).not.toContain("inline-flex");
    expect(rule).toContain("min-height: 44px");
  });
  it("makes the four controls inherit the font", () => {
    expect(read("./base.css")).toMatch(
      /button,\s*input,\s*select,\s*textarea\s*\{[^}]*font:\s*inherit/,
    );
  });
  it("gives the counters a 150 px column and the hero a balanced headline", () => {
    expect(read("./card.css")).toContain("minmax(150px, 1fr)");
    expect(read("./hero.css")).toContain("text-wrap: balance");
  });
});
