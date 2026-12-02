import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Requirement 46: scratch files live only in .cache/. No *.mjs or *.cjs file sits in the
// repository root. A legitimate root config file would need an explicit entry here.

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SCRIPT_FILE = /\.(mjs|cjs)$/;
const ALLOWED: readonly string[] = [];

export function findScratchFiles(names: readonly string[]): string[] {
  return names.filter((n) => SCRIPT_FILE.test(n) && !ALLOWED.includes(n)).sort();
}

describe("repository root has no scratch files", () => {
  it("has no *.mjs or *.cjs file in the root", () => {
    const names = readdirSync(ROOT, { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => e.name);
    const found = findScratchFiles(names);
    expect(
      found,
      `Scratch files in the repository root (use .cache/): ${found.join(", ")}`,
    ).toEqual([]);
  });

  it("flags a.mjs and t1.mjs and ignores config files", () => {
    const names = [
      "a.mjs",
      "t1.mjs",
      "x.cjs",
      "eslint.config.ts",
      "vitest.config.ts",
      "package.json",
    ];
    expect(findScratchFiles(names)).toEqual(["a.mjs", "t1.mjs", "x.cjs"]);
  });
});
