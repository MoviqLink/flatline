import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL(".", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts") ? [path] : [];
  });
}

const FORBIDDEN: Array<[string, RegExp]> = [
  ["node: import", /(?:from\s*|import\s*\(?\s*|require\s*\(\s*)["']node:/],
  ["import from apps/", /from\s*["'][^"']*\bapps\//],
  ["import from scripts/", /from\s*["'][^"']*\bscripts\//],
  ["fetch call", /\bfetch\s*\(/],
  ["Date.now() call", /\bDate\s*\.\s*now\s*\(/],
];

describe("adapter source boundaries", () => {
  const files = sourceFiles(SRC);

  it("finds the adapter source files", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const [label, pattern] of FORBIDDEN) {
    it(`no non-test source file has a ${label}`, () => {
      const offenders = files.filter((file) => pattern.test(readFileSync(file, "utf8")));
      expect(offenders).toEqual([]);
    });
  }
});
