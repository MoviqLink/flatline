import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { recordedEvent, REAL_ROOT, runHook } from "./testkit.mjs";

const run = (name) =>
  runHook("protect-targets.mjs", { stdin: recordedEvent(name, REAL_ROOT), root: REAL_ROOT });

describe("protect-targets", () => {
  it.each([
    ["pre-write-reference", "reference/expected.json"],
    ["pre-write-steering-abs", ".kiro/steering/tech.md"],
    ["pre-write-ripe-fixture", "fixtures/ripe-atlas/"],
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

  it.each([
    "pre-write-allowed",
    "pre-write-docs-other",
    "pre-write-fixtures-other",
    "pre-read-reference",
    "pre-shell",
  ])("lets %s through", (name) => {
    const result = run(name);
    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
  });

  it("lets malformed or empty input through", () => {
    expect(runHook("protect-targets.mjs", { stdin: "not json", root: REAL_ROOT }).code).toBe(0);
    expect(runHook("protect-targets.mjs", { stdin: "", root: REAL_ROOT }).code).toBe(0);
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
    expect(existsSync(join(REAL_ROOT, "scripts/hooks/protect-targets.mjs"))).toBe(true);
  });
});
