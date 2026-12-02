/// <reference types="vite/client" />
import { describe, it, expect } from "vitest";

// Every non-test source file of the engine, as text. `import.meta.glob` is resolved by Vite, so
// this test needs no `node:` import (which is itself forbidden here).
const sources = import.meta.glob<string>(["./**/*.ts", "!./**/*.test.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});

const NODE_BUILTINS = [
  "assert", "buffer", "child_process", "cluster", "crypto", "dns", "events", "fs", "http",
  "http2", "https", "net", "os", "path", "perf_hooks", "process", "readline", "stream",
  "tls", "url", "util", "vm", "worker_threads", "zlib",
]; // prettier-ignore

/** Remove comments so that prose which names a forbidden call is not a violation. */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

/** Violations in one file's text; empty when clean. */
function violations(text: string): string[] {
  const code = stripComments(text);
  const found: string[] = [];
  const specifiers = [
    ...code.matchAll(/\b(?:import|export)\b[^"'`;]*?\bfrom\s*["']([^"']+)["']/g),
    ...code.matchAll(/\bimport\s*["']([^"']+)["']/g),
    ...code.matchAll(/\b(?:import|require)\s*\(\s*["']([^"']+)["']\s*\)/g),
  ].map((m) => m[1] ?? "");
  for (const s of specifiers) {
    if (/(^|\/)adapters(\/|$)|^@flatline\/adapters/.test(s)) found.push(`imports adapters: ${s}`);
    if (/(^|\/)apps(\/|$)|^@flatline\/(web|worker)/.test(s)) found.push(`imports apps: ${s}`);
    if (/(^|\/)scripts(\/|$)/.test(s)) found.push(`imports scripts: ${s}`);
    if (s.startsWith("node:") || NODE_BUILTINS.includes(s)) found.push(`imports Node module: ${s}`);
  }
  if (/(?<![\w$.])(?:globalThis\s*\.\s*)?fetch\s*\(/.test(code)) found.push("calls fetch");
  if (/\bDate\s*\.\s*now\b/.test(code)) found.push("uses Date.now");
  return found;
}

describe("engine boundaries (Requirement 1)", () => {
  it("scans the engine source files", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(0);
    expect(Object.keys(sources).some((f) => f.endsWith("/index.ts"))).toBe(true);
    expect(Object.keys(sources).some((f) => f.endsWith(".test.ts"))).toBe(false);
  });

  it("finds no import of adapters, apps, scripts or node:, and no fetch or Date.now()", () => {
    const report = Object.entries(sources).flatMap(([file, text]) =>
      violations(text).map((v) => `${file}: ${v}`),
    );
    expect(report).toStrictEqual([]);
  });
});

describe("the boundary scanner itself", () => {
  it.each([
    ['import { a } from "@flatline/adapters";', "imports adapters"],
    ['import { a } from "../../adapters/src/x.js";', "imports adapters"],
    ['export * from "../../../apps/web/src/x.js";', "imports apps"],
    ['import x from "../../scripts/validate/main.js";', "imports scripts"],
    ['import { readFileSync } from "node:fs";', "imports Node module"],
    ['import fs from "fs";', "imports Node module"],
    ['const m = await import("node:path");', "imports Node module"],
    ['const r = await fetch("https://example.org");', "calls fetch"],
    ['const r = globalThis.fetch("x");', "calls fetch"],
    ["const t = Date.now();", "uses Date.now"],
  ])("flags %s", (text, expected) => {
    expect(violations(text).join("|")).toContain(expected);
  });

  it("ignores comments and names that only contain the forbidden words", () => {
    const clean = [
      "// Date.now() is forbidden; fetch(x) too",
      "/* import fs from 'node:fs' */",
      "const refetch = (x: number) => x; refetch(1);",
      "const o = { x: 1 }; o.x.toFixed(1);",
    ].join("\n");
    expect(violations(clean)).toStrictEqual([]);
  });
});
