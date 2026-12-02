import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, ".cache", "lint-ignore-check");
const file = join(dir, "bad.ts");
const rel = ".cache/lint-ignore-check/bad.ts";

// Violates ESLint (unused variable, `var`, `any`) and the Prettier format.
const NON_CONFORMING = "var   unused:any   =  {a:1,\n b:2}\n;;\n";

type Run = { code: number; out: string };

function run(args: string[]): Run {
  const bin = join(root, "node_modules", ".bin", args[0]);
  try {
    const out = execFileSync(bin, args.slice(1), { cwd: root, encoding: "utf8", stdio: "pipe" });
    return { code: 0, out };
  } catch (e) {
    const err = e as { status?: number; stdout?: string; stderr?: string };
    return { code: err.status ?? 1, out: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

describe(".cache/ is ignored by lint (Requirements 1.3, 1.4, 1.5)", () => {
  it("does not report a non-conforming file under .cache/ and removes it afterwards", () => {
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(file, NON_CONFORMING);

      // Control: with the ignore rules switched off, both tools do reject the file.
      expect(run(["eslint", "--no-ignore", rel]).code).not.toBe(0);
      expect(run(["prettier", "--check", "--ignore-path", "/dev/null", rel]).code).not.toBe(0);

      // With the repository's ignore rules, neither tool reports it.
      const es = run(["eslint", "--format", "json", rel]);
      expect(es.code).toBe(0);
      const results = JSON.parse(es.out) as { errorCount: number; messages: unknown[] }[];
      expect(results.reduce((n, r) => n + r.errorCount, 0)).toBe(0);

      const pr = run(["prettier", "--check", rel]);
      expect(pr.code).toBe(0);
      expect(pr.out).not.toContain("Code style issues");
    } finally {
      rmSync(file, { force: true });
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
