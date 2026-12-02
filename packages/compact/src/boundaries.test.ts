/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL(".", import.meta.url));
const PACKAGE = join(SRC, "..");
const ENGINE_SRC = join(SRC, "..", "..", "engine", "src");

function sourceFiles(dir: string, includeTests: boolean): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path, includeTests);
    const isTs = entry.name.endsWith(".ts");
    const isTest = entry.name.endsWith(".test.ts");
    return isTs && (includeTests || !isTest) ? [path] : [];
  });
}

const read = (file: string): string => readFileSync(file, "utf8");

const FORBIDDEN: Array<[string, RegExp]> = [
  ["node: import", /(?:from\s*|import\s*\(?\s*|require\s*\(\s*)["']node:/],
  ["import from apps/", /from\s*["'][^"']*\bapps\//],
  ["import from scripts/", /from\s*["'][^"']*\bscripts\//],
  ["import from packages/adapters", /from\s*["'][^"']*(?:packages\/adapters|@flatline\/adapters)/],
  ["fetch call", /\bfetch\s*\(/],
  ["Date.now() call", /\bDate\s*\.\s*now\s*\(/],
  ["value import from the engine", /import\s+(?!type\b)[^;]*?from\s*["']@flatline\/engine/],
  ["export from the engine", /export\s+[^;]*?from\s*["']@flatline\/engine/],
];

describe("compact package source boundaries", () => {
  const files = sourceFiles(SRC, false);

  it("finds the package source files", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const [label, pattern] of FORBIDDEN) {
    it(`no non-test source file has a ${label}`, () => {
      const offenders = files.filter((file) => pattern.test(read(file)));
      expect(offenders).toEqual([]);
    });
  }

  it("declares no runtime dependency", () => {
    const manifest = JSON.parse(read(join(PACKAGE, "package.json"))) as Record<string, unknown>;
    expect(manifest["dependencies"]).toBeUndefined();
  });

  it("states the two byte limits as literals in settings.ts only", () => {
    const offenders = files.filter(
      (file) => !file.endsWith("settings.ts") && /(?<![\w.])(?:200|67)(?![\w.])/.test(read(file)),
    );
    expect(offenders).toEqual([]);
    expect(read(join(SRC, "settings.ts"))).toMatch(/value:\s*200\b/);
    expect(read(join(SRC, "settings.ts"))).toMatch(/value:\s*67\b/);
  });

  it("is imported by nothing in the engine", () => {
    const offenders = sourceFiles(ENGINE_SRC, true).filter((file) =>
      /@flatline\/compact|packages\/compact/.test(read(file)),
    );
    expect(offenders).toEqual([]);
  });

  it("defines no sentinel report line and exports no function for one", () => {
    const pattern = /\b(?:encode|decode|print|parse|format|serialise|serialize)\w*Report\w*/i;
    const offenders = sourceFiles(SRC, false).filter((file) => pattern.test(read(file)));
    expect(offenders).toEqual([]);
    const defined = files.filter((file) => /interface\s+SentinelReport\b/.test(read(file)));
    expect(defined.map((file) => file.slice(SRC.length))).toEqual(["sentinel-report.ts"]);
  });
});
