// Property tests for lint-on-save (spec hook-lint-on-save).
// Property 1, fix checking, is at the end of the file.
// Property 2, preservation: wherever the path source is unambiguous, the fixed filePathOf picks
// the same path as the code before the fix, and the hook keeps its exit codes and silence.
import { cpSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { filePathOf } from "./lint-on-save.mjs";
import { REAL_ROOT, runHook, tempRepo } from "./testkit.mjs";

type Event = Record<string, unknown> | undefined;

/** Verbatim copy of filePathOf before the fix. */
function legacyFilePathOf(argv: string[], event: Event): string | undefined {
  if (argv[0]) return argv[0];
  const input = (event?.tool_input ?? event) as Record<string, unknown> | undefined;
  for (const key of ["filePath", "file_path", "path", "file"]) {
    if (typeof input?.[key] === "string") return input[key] as string;
  }
  return undefined;
}

const segment = fc.stringMatching(/^[a-z0-9_-]{1,8}$/);
const extension = fc.constantFrom(".ts", ".tsx", ".md", ".json", ".mjs", "");
const realPath = fc
  .tuple(fc.boolean(), fc.array(segment, { minLength: 1, maxLength: 4 }), extension)
  .map(([absolute, parts, ext]) => `${absolute ? "/repo/" : ""}${parts.join("/")}${ext}`);
const placeholder = fc.oneof(
  fc.constantFrom("{{filePath}}", "{{ file_path }}", "{{x}}"),
  fc.stringMatching(/^[a-z ]{0,6}\{\{[a-zA-Z_ ]{1,12}\}\}[a-z ]{0,6}$/),
);
const noUsableEvent = fc.constantFrom<Event>(undefined, {}, { hook_event_name: "PostFileSave" });
const legacyKey = fc.constantFrom("filePath", "file_path", "path", "file");

/** Real argument; stdin has no path, or the same path in file_path, or legacy keys under tool_input. */
const realArgument = fc.oneof(
  fc.tuple(realPath, noUsableEvent).map(([p, e]) => ({ argv: [p], event: e })),
  realPath.map((p) => ({ argv: [p], event: { hook_event_name: "PostFileSave", file_path: p } })),
  fc
    .tuple(realPath, legacyKey, realPath)
    .map(([p, k, q]) => ({ argv: [p], event: { tool_input: { [k]: q } } })),
);

/** No argument; a legacy key either under tool_input or at the top level (never both). */
const legacyEvent = fc.oneof(
  fc.tuple(legacyKey, realPath).map(([k, p]) => ({ argv: [], event: { tool_input: { [k]: p } } })),
  fc
    .tuple(fc.constantFrom("file_path", "path", "file"), realPath)
    .map(([k, p]) => ({ argv: [], event: { cwd: "/repo", [k]: p } })),
);

describe("Property 2: lint-on-save preserves every unambiguous invocation", () => {
  it("picks the same path as before for a real argument or a legacy key", () => {
    fc.assert(
      fc.property(fc.oneof(realArgument, legacyEvent), ({ argv, event }) => {
        expect(filePathOf(argv, event)).toBe(legacyFilePathOf(argv, event));
      }),
      { numRuns: 500 },
    );
  });

  it("never yields a lintable path from a placeholder or empty argument without a stdin path", () => {
    fc.assert(
      fc.property(fc.oneof(placeholder, fc.constant("")), noUsableEvent, (arg, event) => {
        const fixed = filePathOf([arg], event);
        const legacy = legacyFilePathOf([arg], event);
        for (const picked of [fixed, legacy]) {
          expect(picked === undefined || !/\.tsx?$/.test(picked)).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });
});

const DATE_NOW = ["Date", "now()"].join(".");
let repo: ReturnType<typeof tempRepo>;

beforeAll(() => {
  repo = tempRepo();
  cpSync(join(REAL_ROOT, "eslint.config.ts"), join(repo.root, "eslint.config.ts"));
  symlinkSync(join(REAL_ROOT, "node_modules"), join(repo.root, "node_modules"));
  repo.write("packages/engine/src/clean.ts", "export const one = 1;\n");
  repo.write("packages/engine/src/dirty.ts", `export const t = ${DATE_NOW};\n`);
  repo.write("packages/engine/src/notes.md", "text\n");
  repo.write("packages/engine/src/data.json", "{}\n");
  repo.write("packages/engine/src/deep/a/clean.tsx", "export const one = 1;\n");
  repo.write("packages/engine/src/deep/a/dirty.tsx", `export const t = ${DATE_NOW};\n`);
});
afterAll(() => repo.dispose());

describe("Property 2 end to end: exit codes and silence are unchanged", () => {
  it("lints dirty files, and is silent on clean, non-TypeScript and missing files", () => {
    const file = fc.constantFrom("clean.ts", "dirty.ts", "notes.md", "data.json", "missing.ts");
    const form = fc.constantFrom("relative", "absolute");
    const stdin = fc.constantFrom("empty", "garbage", "same");
    fc.assert(
      fc.property(file, form, stdin, (name, how, input) => {
        const rel = `packages/engine/src/${name}`;
        const arg = how === "absolute" ? join(repo.root, rel) : rel;
        const event =
          input === "empty"
            ? ""
            : input === "garbage"
              ? "not json"
              : JSON.stringify({ hook_event_name: "PostFileSave", file_path: arg });
        const result = runHook("lint-on-save.mjs", { root: repo.root, args: [arg], stdin: event });
        if (name === "dirty.ts") {
          expect(result.code).toBe(1);
          expect(result.stderr).toContain(rel);
        } else {
          expect(result).toMatchObject({ code: 0, stdout: "", stderr: "" });
        }
      }),
      { numRuns: 12 },
    );
  }, 120_000);
});

// Property 1, fix checking: with the real PostFileSave event and any unreplaced placeholder as
// the argument, the hook lints the file named in file_path.
describe("Property 1: lint-on-save lints the file named in file_path", () => {
  const extras = fc.dictionary(
    fc.stringMatching(/^[a-z_]{1,10}$/).filter((k) => !["file_path", "tool_input"].includes(k)),
    fc.oneof(fc.string(), fc.integer(), fc.boolean()),
    { maxKeys: 3 },
  );

  it("picks file_path whatever the placeholder and the other fields", () => {
    fc.assert(
      fc.property(placeholder, realPath, extras, fc.string(), (arg, path, extra, session) => {
        const event = {
          ...extra,
          session_id: session,
          hook_event_name: "PostFileSave",
          cwd: "/repo",
          file_path: path,
        };
        expect(filePathOf([arg], event)).toBe(path);
      }),
      { numRuns: 500 },
    );
  });

  it("exits 1 for dirty files and is silent for clean ones, end to end", () => {
    const target = fc.constantFrom(
      ["packages/engine/src/clean.ts", false],
      ["packages/engine/src/dirty.ts", true],
      ["packages/engine/src/deep/a/clean.tsx", false],
      ["packages/engine/src/deep/a/dirty.tsx", true],
    );
    fc.assert(
      fc.property(placeholder, target, extras, (arg, [rel, dirty], extra) => {
        const stdin = JSON.stringify({
          ...extra,
          session_id: "sess_00000000-0000-0000-0000-000000000000",
          hook_event_name: "PostFileSave",
          cwd: repo.root,
          file_path: join(repo.root, rel),
        });
        const result = runHook("lint-on-save.mjs", { root: repo.root, args: [arg], stdin });
        if (dirty) {
          expect(result.code).toBe(1);
          expect(result.stderr).toContain(rel);
        } else {
          expect(result).toMatchObject({ code: 0, stdout: "", stderr: "" });
        }
      }),
      { numRuns: 12 },
    );
  }, 120_000);
});
