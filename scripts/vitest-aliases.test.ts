/**
 * Every library package whose `main` points into `dist/` must be aliased to its source in
 * `vitest.config.ts`, so that a missing or stale build never decides a test.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import config from "../vitest.config.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

interface Manifest {
  workspaces?: string[];
  name?: string;
  main?: string;
}

function readJson(path: string): Manifest {
  return JSON.parse(readFileSync(path, "utf8")) as Manifest;
}

const dirs = (readJson(join(ROOT, "package.json")).workspaces ?? []).filter((w) =>
  w.startsWith("packages/"),
);
const libraries = dirs
  .map((dir) => ({ dir, manifest: readJson(join(ROOT, dir, "package.json")) }))
  .filter((p) => p.manifest.main?.startsWith("./dist/"));

interface Alias {
  find: string | RegExp;
  replacement: string;
}
const aliases = (config.resolve?.alias ?? []) as Alias[];

describe("vitest aliases", () => {
  it("finds the library packages", () => {
    expect(libraries.length).toBeGreaterThanOrEqual(4);
  });
  for (const { dir, manifest } of libraries) {
    it(`aliases ${manifest.name} to its source, exact match only`, () => {
      const name = manifest.name as string;
      const alias = aliases.find((a) => a.find instanceof RegExp && a.find.test(name));
      expect(alias).toBeDefined();
      expect((alias?.find as RegExp).test(`${name}/sub`)).toBe(false);
      expect(alias?.replacement).toBe(join(ROOT, dir, "src/index.ts"));
    });
  }
});
