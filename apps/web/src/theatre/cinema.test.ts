// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./cinema.css", import.meta.url), "utf8");

describe("cinema.css", () => {
  it("hides the top bar, rail and panel with display none under the cinema class", () => {
    const block = /((?:\.cinema \.[\w-]+,\s*)*\.cinema \.[\w-]+)\s*\{([^}]*)\}/.exec(css);
    expect(block?.[2]).toMatch(/display:\s*none/);
    for (const part of ["top-bar", "rail", "right-panel"])
      expect(block?.[1]).toContain(`.cinema .${part}`);
  });

  it("never hides the simulation label", () => {
    expect(css).not.toMatch(/\.cinema[^{]*simulation/);
    expect(css).not.toMatch(/\.simulation-label\s*\{[^}]*display:\s*none/);
  });
});
