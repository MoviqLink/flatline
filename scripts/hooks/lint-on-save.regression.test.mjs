// Regression test for the lint-on-save bug: the client passes the "{{filePath}}" placeholder
// unreplaced and puts the real path in the `file_path` field of the event on stdin.
// Event shape as recorded in .cache/hooks/events/lint-on-save.last.json.
import { cpSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { REAL_ROOT, runHook, tempRepo } from "./testkit.mjs";

const DATE_NOW = ["Date", "now()"].join(".");

let repo;
beforeAll(() => {
  repo = tempRepo();
  cpSync(join(REAL_ROOT, "eslint.config.ts"), join(repo.root, "eslint.config.ts"));
  symlinkSync(join(REAL_ROOT, "node_modules"), join(repo.root, "node_modules"));
  repo.write("packages/engine/src/clock.ts", `export const t = ${DATE_NOW};\n`);
});
afterAll(() => repo.dispose());

const realEvent = () =>
  JSON.stringify({
    session_id: "sess_00000000-0000-0000-0000-000000000000",
    hook_event_name: "PostFileSave",
    cwd: repo.root,
    file_path: join(repo.root, "packages/engine/src/clock.ts"),
  });

// Each case starts ESLint in a throw-away repository; a cold start can pass 5 s under load.
const ESLINT = { timeout: 30_000 };

describe("lint-on-save with the real PostFileSave event", ESLINT, () => {
  it("lints the file named in file_path when the argument is the unreplaced placeholder", () => {
    const result = runHook("lint-on-save.mjs", {
      root: repo.root,
      args: ["{{filePath}}"],
      stdin: realEvent(),
    });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("packages/engine/src/clock.ts");
    expect(result.stderr).toContain("no-restricted-properties");
  });

  it("lints the file named in file_path when no argument is given", () => {
    const result = runHook("lint-on-save.mjs", { root: repo.root, stdin: realEvent() });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("packages/engine/src/clock.ts");
  });
});
