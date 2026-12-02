import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { blockReason, WRITE_TOOLS } from "./protect-targets.mjs";
import { recordedEvent, REAL_ROOT, runHook } from "./testkit.mjs";

const run = (name) =>
  runHook("protect-targets.mjs", { stdin: recordedEvent(name, REAL_ROOT), root: REAL_ROOT });

describe("protect-targets", () => {
  it.each([
    ["pre-write-reference", "reference/expected.json"],
    ["pre-write-steering-abs", ".kiro/steering/tech.md"],
    ["pre-edit-reference", "reference/expected.json"],
    ["pre-write-ripe-fixture", "fixtures/ripe-atlas/"],
    ["pre-write-fixtures-energy-charts", "fixtures/energy-charts/"],
    ["pre-write-fixtures-ioda", "fixtures/ioda/"],
    ["pre-write-fixtures-ree", "fixtures/ree/"],
    ["pre-write-fixtures-ripestat", "fixtures/ripestat/"],
    ["pre-write-fixtures-sensor-community", "fixtures/sensor-community/"],
    ["pre-write-fixtures-wspr", "fixtures/wspr/"],
    ["pre-write-fixtures-new-folder", "fixtures/new-witness/"],
    ["pre-write-sources", "docs/sources.md"],
    ["pre-write-license", "license"],
    ["pre-write-traversal", "reference/events.json"],
  ])("blocks %s with exit 2 and one line on STDERR", (name, mentions) => {
    const result = run(name);
    expect(result.code).toBe(2);
    expect(result.stderr.trim().split("\n")).toHaveLength(1);
    expect(result.stderr).toContain(mentions);
    expect(result.stdout).toBe("");
  });

  it.each(["pre-write-allowed", "pre-write-docs-other", "pre-read-reference", "pre-shell"])(
    "lets %s through",
    (name) => {
      const result = run(name);
      expect(result.code).toBe(0);
      expect(result.stderr).toBe("");
    },
  );

  it("lets malformed or empty input through", () => {
    expect(runHook("protect-targets.mjs", { stdin: "not json", root: REAL_ROOT }).code).toBe(0);
    expect(runHook("protect-targets.mjs", { stdin: "", root: REAL_ROOT }).code).toBe(0);
  });

  const fsWrite = (path, cwd = REAL_ROOT, tool = "fs_write") => ({
    hook_event_name: "PreToolUse",
    cwd,
    tool_name: tool,
    tool_input: { path, text: "x" },
  });

  it.each([
    "FIXTURES/IODA/x.json",
    "fixtures/ioda",
    "fixtures/ioda/README.md",
    "docs/../fixtures/ree/a/b.json",
  ])("blocks %s", (path) => {
    expect(blockReason(fsWrite(path))).toMatch(/^Blocked: .* is under fixtures\/[a-z-]+\//);
  });

  it.each(["fixtures/README.md", "fixtures/../docs/x.md", "fixtures/not-a-folder"])(
    "allows %s",
    (path) => {
      expect(blockReason(fsWrite(path))).toBeUndefined();
    },
  );

  it("resolves a relative path against the event cwd", () => {
    expect(blockReason(fsWrite("x/new.json", join(REAL_ROOT, "fixtures/wspr")))).toContain(
      "fixtures/wspr/",
    );
  });

  it.each(["fs_append", "delete_file"])("blocks %s on a fixture", (tool) => {
    expect(
      blockReason(fsWrite(join(REAL_ROOT, "fixtures/ioda/a.json"), REAL_ROOT, tool)),
    ).toBeTruthy();
  });

  it("does not guard paths outside the repository (the fetcher cache, for example)", () => {
    expect(blockReason(fsWrite("/tmp/fixtures/ioda/a.json"))).toBeUndefined();
  });

  it("keeps the matcher in .kiro/hooks in step with the script's tool list", () => {
    const file = JSON.parse(
      readFileSync(join(REAL_ROOT, ".kiro/hooks/protect-targets.json"), "utf8"),
    );
    const hook = file.hooks[0];
    expect(hook.trigger).toBe("PreToolUse");
    const matcher = new RegExp(hook.matcher);
    expect(matcher.test("fs_write")).toBe(true);
    expect(matcher.test("fs_read")).toBe(false);
    expect(hook.matcher).toBe(WRITE_TOOLS.source);
    expect(existsSync(join(REAL_ROOT, "scripts/hooks/protect-targets.mjs"))).toBe(true);
  });
});
