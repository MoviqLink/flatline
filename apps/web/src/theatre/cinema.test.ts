// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./cinema.css", import.meta.url), "utf8");

describe("cinema.css", () => {
  it("hides nav, rail and panel with display none under the cinema class", () => {
    const block =
      /\.cinema \.nav-bar,\s*\.cinema \.rail,\s*\.cinema \.right-panel\s*\{([^}]*)\}/.exec(css);
    expect(block?.[1]).toMatch(/display:\s*none/);
  });

  it("never hides the simulation label", () => {
    expect(css).not.toMatch(/\.cinema[^{]*simulation/);
    expect(css).not.toMatch(/\.simulation-label\s*\{[^}]*display:\s*none/);
  });
});
