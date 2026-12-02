// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "../styles/contrast.js";
import { TOKENS } from "../styles/tokens.js";

const read = (file: string): string => readFileSync(new URL(file, import.meta.url), "utf8");
const cinemaCss = read("./cinema.css");
const theatreCss = read("./theatre.css");
const appCss = read("../styles/base.css");

describe("Simulation label CSS", () => {
  it("is never hidden by a rule", () => {
    for (const css of [cinemaCss, theatreCss, appCss]) {
      expect(css).not.toMatch(/simulation[^{]*\{[^}]*display:\s*none/);
      expect(css).not.toMatch(/\.cinema[^{]*simulation/);
    }
  });

  it("is 13 px or larger in a pair of at least 4.5:1", () => {
    const rule = /\.simulation-label\s*\{([^}]*)\}/.exec(cinemaCss)?.[1] ?? "";
    expect(rule).toContain("font-size: var(--size-label)");
    expect(rule).toContain("color: var(--ink)");
    expect(TOKENS["--night"]).toBeDefined();
    expect(contrastRatio(TOKENS["--ink"], TOKENS["--night"])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(TOKENS["--ink"], TOKENS["--panel"])).toBeGreaterThanOrEqual(4.5);
  });
});
