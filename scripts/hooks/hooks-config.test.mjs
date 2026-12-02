// Exploration and fix-checking tests for the fixture guard of protect-targets, the tool names
// in its matcher, and the measured timeout of green-before-done.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { WRITE_TOOLS } from "./protect-targets.mjs";
import { REAL_ROOT, runHook } from "./testkit.mjs";

const FIXTURE_FOLDERS = [
  "energy-charts",
  "ioda",
  "ree",
  "ripe-atlas",
  "ripestat",
  "sensor-community",
  "wspr",
];

const write = (path) =>
  JSON.stringify({
    session_id: "sess_00000000-0000-0000-0000-000000000000",
    hook_event_name: "PreToolUse",
    cwd: REAL_ROOT,
    tool_name: "fs_write",
    tool_input: { path: join(REAL_ROOT, path), text: "x" },
  });

const readJson = (path) => JSON.parse(readFileSync(join(REAL_ROOT, path), "utf8"));

describe("protect-targets guards every folder under fixtures/", () => {
  it("the folder list matches the repository", () => {
    for (const folder of FIXTURE_FOLDERS) {
      expect(existsSync(join(REAL_ROOT, "fixtures", folder)), folder).toBe(true);
    }
  });

  it.each(FIXTURE_FOLDERS)("blocks a write under fixtures/%s/", (folder) => {
    const result = runHook("protect-targets.mjs", {
      root: REAL_ROOT,
      stdin: write(`fixtures/${folder}/x/new.json`),
    });
    expect(result.code).toBe(2);
    expect(result.stderr.trim().split("\n")).toHaveLength(1);
    expect(result.stderr).toContain(`fixtures/${folder}/`);
  });
});

describe("protect-targets matcher", () => {
  it("names the same write tools as the script, including fs_append and delete_file", () => {
    const hook = readJson(".kiro/hooks/protect-targets.json").hooks[0];
    const names = (source) => source.replace(/^\^\(/, "").replace(/\)\$$/, "").split("|").sort();
    expect(names(hook.matcher)).toEqual(names(WRITE_TOOLS.source));
    for (const tool of ["fs_write", "str_replace", "fs_append", "delete_file"]) {
      expect(new RegExp(hook.matcher).test(tool), tool).toBe(true);
    }
  });
});

describe("lint-on-save hook file", () => {
  it("passes no {{filePath}} placeholder, which the client does not replace", () => {
    const hook = readJson(".kiro/hooks/lint-on-save.json").hooks[0];
    expect(hook.trigger).toBe("PostFileSave");
    expect(hook.matcher).toBe("\\.tsx?$");
    expect(hook.action.command).toBe("node scripts/hooks/lint-on-save.mjs");
  });
});

// measure-green.mjs sets FLATLINE_MEASURING while it times the full check, so the check does not
// depend on the file it is about to write.
describe.skipIf(process.env.FLATLINE_MEASURING)("green-before-done timeout", () => {
  it("is measured, at least 180 seconds and at least three times the slowest run", () => {
    const hook = readJson(".kiro/hooks/green-before-done.json").hooks[0];
    const timing = readJson("scripts/hooks/green-before-done.timing.json");
    expect(timing.runsSeconds).toHaveLength(3);
    const slowest = Math.max(...timing.runsSeconds);
    expect(timing.slowestSeconds).toBe(slowest);
    expect(timing.timeoutSeconds).toBe(Math.max(180, Math.ceil(3 * slowest)));
    expect(typeof hook.timeout).toBe("number");
    expect(hook.timeout).toBe(timing.timeoutSeconds);
  });

  it("is reported in docs/KIRO.md with the three runs", () => {
    const timing = readJson("scripts/hooks/green-before-done.timing.json");
    const docs = readFileSync(join(REAL_ROOT, "docs/KIRO.md"), "utf8");
    for (const run of timing.runsSeconds) expect(docs).toContain(`${run.toFixed(1)} s`);
    expect(docs).toContain(`${timing.timeoutSeconds} s`);
  });
});
