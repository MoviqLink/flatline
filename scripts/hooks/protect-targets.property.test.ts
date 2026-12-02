// Property tests for protect-targets (spec hook-lint-on-save).
// Property 4, preservation: for every path outside fixtures/ and every tool the old matcher
// knew, the fixed blockReason gives exactly the verdict and the message it gave before.
// Property 3, fix checking, is at the end of the file.
import { isAbsolute, relative, resolve } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { blockReason, WRITE_TOOLS } from "./protect-targets.mjs";
import { REAL_ROOT, runHook } from "./testkit.mjs";

type Event = Record<string, unknown> | undefined;

// Verbatim copy of the code before the fix.
const LEGACY_PREFIXES = ["reference/", "fixtures/ripe-atlas/", ".kiro/steering/"];
const LEGACY_FILES = ["docs/sources.md", "license"];
const LEGACY_TOOLS =
  /^(fs_write|write|fsWrite|fsAppend|str_replace|strReplace|edit|multiEdit|delete|deleteFile|create)$/;
const PATH_KEYS = ["path", "file_path", "filePath", "file", "target", "targetFile", "destination"];

function legacyCollectPaths(input: unknown): string[] {
  const found: string[] = [];
  if (input === null || typeof input !== "object") return found;
  const record = input as Record<string, unknown>;
  for (const key of PATH_KEYS) {
    const value = record[key];
    if (typeof value === "string") found.push(value);
  }
  for (const key of ["paths", "files"]) {
    const value = record[key];
    if (Array.isArray(value)) found.push(...value.filter((v) => typeof v === "string"));
  }
  return found;
}

function legacyRepoRelative(path: string, cwd: string, root: string): string {
  const absolute = isAbsolute(path) ? path : resolve(cwd, path);
  return relative(root, resolve(absolute)).split("\\").join("/").toLowerCase();
}

function legacyBlockReason(event: Event, root: string): string | undefined {
  if (!event || typeof event.tool_name !== "string" || !LEGACY_TOOLS.test(event.tool_name))
    return undefined;
  const cwd = typeof event.cwd === "string" ? event.cwd : root;
  for (const path of legacyCollectPaths(event.tool_input)) {
    const rel = legacyRepoRelative(path, cwd, root);
    if (rel.startsWith("../") || rel === "..") continue;
    const prefix = LEGACY_PREFIXES.find((p) => rel.startsWith(p));
    if (prefix || LEGACY_FILES.includes(rel)) {
      const target = prefix ?? rel;
      return `Blocked: ${rel} is protected (${target}). These files are acceptance targets and rules; do not change them to make a check pass.`;
    }
  }
  return undefined;
}

const ROOT = "/repo";
const randomCase = (text: string, flips: boolean[]) =>
  [...text].map((c, i) => (flips[i % flips.length] ? c.toUpperCase() : c)).join("");
const segment = fc.stringMatching(/^[a-z0-9._-]{1,8}$/).filter((s) => s !== "." && s !== "..");
const start = fc.oneof(
  fc.constantFrom("reference", ".kiro/steering", ".kiro/specs", "docs", "packages", "apps"),
  segment.filter((s) => s !== "fixtures"),
);
const outsideFixtures = fc.oneof(
  fc.constantFrom("docs/SOURCES.md", "LICENSE", "README.md", "fixtures"),
  fc
    .tuple(start, fc.array(segment, { minLength: 1, maxLength: 3 }))
    .map(([s, rest]) => [s, ...rest].join("/")),
);
const path = fc
  .tuple(outsideFixtures, fc.array(fc.boolean(), { minLength: 1, maxLength: 8 }), fc.boolean())
  .map(([p, flips, absolute]) => {
    const cased = randomCase(p, flips);
    return absolute ? `${ROOT}/${cased}` : cased;
  });
const legacyTool = fc.constantFrom(...LEGACY_TOOLS.source.slice(2, -2).split("|"));
const toolInput = fc.oneof(
  path.map((p) => ({ path: p, text: "x" })),
  path.map((p) => ({ path: p, oldStr: "a", newStr: "b", replace_all: false })),
  fc.array(path, { minLength: 1, maxLength: 3 }).map((paths) => ({ paths })),
);

describe("Property 4: protect-targets preserves every path outside fixtures/", () => {
  it("gives the same verdict and message as before", () => {
    fc.assert(
      fc.property(legacyTool, toolInput, (tool, input) => {
        const event = {
          hook_event_name: "PreToolUse",
          cwd: ROOT,
          tool_name: tool,
          tool_input: input,
        };
        expect(blockReason(event, ROOT)).toBe(legacyBlockReason(event, ROOT));
      }),
      { numRuns: 1000 },
    );
  });

  it("lets tools outside the matcher, empty input and unparseable events through", () => {
    const other = fc.constantFrom("fs_read", "execute_bash", "grep_search", "read_file");
    fc.assert(
      fc.property(other, toolInput, (tool, input) => {
        expect(
          blockReason({ tool_name: tool, cwd: ROOT, tool_input: input }, ROOT),
        ).toBeUndefined();
      }),
      { numRuns: 200 },
    );
    expect(blockReason(undefined, ROOT)).toBeUndefined();
    expect(blockReason({}, ROOT)).toBeUndefined();
    expect(blockReason({ tool_name: "fs_write" }, ROOT)).toBeUndefined();
    expect(runHook("protect-targets.mjs", { stdin: "not json", root: REAL_ROOT }).code).toBe(0);
    expect(runHook("protect-targets.mjs", { stdin: "", root: REAL_ROOT }).code).toBe(0);
  });
});

// Property 3, fix checking: a write tool aimed at anything under fixtures/<folder>/ is blocked,
// for every folder name (also ones that do not exist yet), path form, case and depth.
describe("Property 3: protect-targets blocks every folder under fixtures/", () => {
  const tools = WRITE_TOOLS.source.slice(2, -2).split("|");
  const folder = fc.stringMatching(/^[a-z0-9][a-z0-9._-]{0,15}$/);
  const rest = fc.array(segment, { minLength: 1, maxLength: 3 });

  it("returns a reason naming the fixture folder", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...tools),
        folder,
        rest,
        fc.array(fc.boolean(), { minLength: 1, maxLength: 8 }),
        fc.boolean(),
        (tool, name, parts, flips, absolute) => {
          const rel = randomCase(["fixtures", name, ...parts].join("/"), flips);
          const event = {
            hook_event_name: "PreToolUse",
            cwd: ROOT,
            tool_name: tool,
            tool_input: { path: absolute ? `${ROOT}/${rel}` : rel, text: "x" },
          };
          expect(blockReason(event, ROOT)).toContain(`under fixtures/${name}/`);
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("exits 2 with exactly one line on STDERR", () => {
    fc.assert(
      fc.property(fc.constantFrom(...tools), folder, rest, (tool, name, parts) => {
        const stdin = JSON.stringify({
          session_id: "sess_00000000-0000-0000-0000-000000000000",
          hook_event_name: "PreToolUse",
          cwd: REAL_ROOT,
          tool_name: tool,
          tool_input: { path: `${REAL_ROOT}/fixtures/${name}/${parts.join("/")}`, text: "x" },
        });
        const result = runHook("protect-targets.mjs", { root: REAL_ROOT, stdin });
        expect(result.code).toBe(2);
        expect(result.stderr.trim().split("\n")).toHaveLength(1);
        expect(result.stdout).toBe("");
      }),
      { numRuns: 15 },
    );
  }, 60_000);
});
