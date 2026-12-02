import { cpSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { filePathOf, isPlaceholder } from "./lint-on-save.mjs";
import { REAL_ROOT, runHook, tempRepo } from "./testkit.mjs";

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

// The real call: the placeholder argument unreplaced, the path in file_path on stdin
// (scripts/hooks/events/post-file-save.json has the same shape).
const save = (path) =>
  runHook("lint-on-save.mjs", {
    root: repo.root,
    args: ["{{filePath}}"],
    stdin: JSON.stringify({
      session_id: "sess_00000000-0000-0000-0000-000000000000",
      hook_event_name: "PostFileSave",
      cwd: repo.root,
      file_path: join(repo.root, path),
    }),
  });

// Each case starts ESLint in a throw-away repository; a cold start can pass 5 s under load.
const ESLINT = { timeout: 30_000 };

describe("lint-on-save", ESLINT, () => {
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

  it("still reads the older tool_input.filePath key when no argument is given", () => {
    const stdin = JSON.stringify({ tool_input: { filePath: "packages/engine/src/clock.ts" } });
    expect(runHook("lint-on-save.mjs", { root: repo.root, stdin }).code).toBe(1);
  });
});

describe("filePathOf", () => {
  const event = (extra) => ({ hook_event_name: "PostFileSave", cwd: "/r", ...extra });

  it("takes file_path from the event before the argument", () => {
    expect(filePathOf(["{{filePath}}"], event({ file_path: "/r/a.ts" }))).toBe("/r/a.ts");
    expect(filePathOf(["/r/other.ts"], event({ file_path: "/r/a.ts" }))).toBe("/r/a.ts");
  });

  it("falls back to a real argument when the event has no usable file_path", () => {
    expect(filePathOf(["/r/a.ts"], undefined)).toBe("/r/a.ts");
    expect(filePathOf(["/r/a.ts"], event({ file_path: "{{filePath}}" }))).toBe("/r/a.ts");
    expect(filePathOf(["/r/a.ts"], event({ file_path: "" }))).toBe("/r/a.ts");
    expect(filePathOf(["/r/a.ts"], event({ file_path: 3 }))).toBe("/r/a.ts");
  });

  it.each(["filePath", "file_path", "path", "file"])("reads the older key %s", (key) => {
    expect(filePathOf([], { tool_input: { [key]: "a.ts" } })).toBe("a.ts");
  });

  it("returns undefined when nothing holds a usable path", () => {
    expect(filePathOf(["{{filePath}}"], undefined)).toBeUndefined();
    expect(filePathOf(["{{ file_path }}"], event({}))).toBeUndefined();
    expect(filePathOf(["x {{filePath}} y"], event({}))).toBeUndefined();
    expect(filePathOf([""], event({ file_path: null }))).toBeUndefined();
    expect(filePathOf([], { tool_input: { path: "{{filePath}}" } })).toBeUndefined();
  });

  it("recognises placeholders", () => {
    expect(isPlaceholder("{{filePath}}")).toBe(true);
    expect(isPlaceholder("{{ file_path }}")).toBe(true);
    expect(isPlaceholder("a {{x}} b")).toBe(true);
    expect(isPlaceholder("/r/{a}.ts")).toBe(false);
    expect(isPlaceholder("/r/a.ts")).toBe(false);
  });
});

describe("engine purity rules", ESLINT, () => {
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
