import { cpSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recordedEvent, REAL_ROOT, runHook, tempRepo } from "./testkit.mjs";

// Purity rules of packages/engine. Built from parts so this file does not trip its own rules.
const DATE_NOW = ["Date", "now()"].join(".");
const MATH_RANDOM = ["Math", "random()"].join(".");
const NEW_DATE = ["new", " Date()"].join("");

let repo;
beforeAll(() => {
  repo = tempRepo();
  cpSync(join(REAL_ROOT, "eslint.config.ts"), join(repo.root, "eslint.config.ts"));
  symlinkSync(join(REAL_ROOT, "node_modules"), join(repo.root, "node_modules"));
  repo.write(
    "packages/engine/src/clean.ts",
    "export const add = (a: number, b: number): number => a + b;\n",
  );
  repo.write("packages/engine/src/clock.ts", `export const t = ${DATE_NOW};\n`);
  repo.write("packages/adapters/src/clock.ts", `export const t = ${DATE_NOW};\n`);
  repo.write("notes.md", "not typescript\n");
});
afterAll(() => repo.dispose());

const save = (path) =>
  runHook("lint-on-save.mjs", {
    root: repo.root,
    args: [join(repo.root, path)],
    stdin: recordedEvent("post-file-save", repo.root),
  });

describe("lint-on-save", () => {
  it("reports an engine purity violation and exits 1", () => {
    const result = save("packages/engine/src/clock.ts");
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("packages/engine/src/clock.ts");
    expect(result.stderr).toContain("no-restricted-properties");
  });

  it("is silent on a clean file", () => {
    const result = save("packages/engine/src/clean.ts");
    expect(result).toMatchObject({ code: 0, stderr: "" });
  });

  it("does not apply engine rules outside packages/engine", () => {
    expect(save("packages/adapters/src/clock.ts").code).toBe(0);
  });

  it("ignores files that are not .ts or .tsx", () => {
    expect(save("notes.md")).toMatchObject({ code: 0, stderr: "" });
  });

  it("reads the path from the event when no argument is given", () => {
    const stdin = JSON.stringify({ tool_input: { filePath: "packages/engine/src/clock.ts" } });
    expect(runHook("lint-on-save.mjs", { root: repo.root, stdin }).code).toBe(1);
  });
});

describe("engine purity rules", () => {
  const cases = [
    ["Date.now", `export const a = ${DATE_NOW};`, "no-restricted-properties"],
    ["Math.random", `export const a = ${MATH_RANDOM};`, "no-restricted-properties"],
    ["new Date()", `export const a = ${NEW_DATE};`, "no-restricted-syntax"],
    ["fetch", 'export const a = () => fetch("x");', "no-restricted-globals"],
    ["process", "export const a = process.env;", "no-restricted-globals"],
    [
      "globalThis.fetch",
      'export const a = () => globalThis.fetch("x");',
      "no-restricted-properties",
    ],
    [
      "node: import",
      'import { readFileSync } from "node:fs";\nexport const a = readFileSync;',
      "no-restricted-imports",
    ],
  ];
  it.each(cases)("rejects %s", (_name, code, rule) => {
    repo.write("packages/engine/src/case.ts", `${code}\n`);
    const result = save("packages/engine/src/case.ts");
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(rule);
  });

  it("accepts a Date built from an argument", () => {
    repo.write(
      "packages/engine/src/case.ts",
      "export const a = (s: number): Date => new Date(s * 1000);\n",
    );
    expect(save("packages/engine/src/case.ts").code).toBe(0);
  });
});
