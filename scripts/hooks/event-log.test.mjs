// Every hook keeps the last raw event it received in .cache/hooks/events/<hook>.last.json.
// That log is how the real event shapes were found; it must keep working.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { recordedEvent, runHook, tempRepo } from "./testkit.mjs";

let repo;
afterEach(() => repo?.dispose());

const pass = JSON.stringify([["step one", ["node", "-e", "0"]]]);

describe("event log", () => {
  it.each([
    ["protect-targets", "pre-write-allowed"],
    ["lint-on-save", "post-file-save"],
    ["publishable", "stop"],
    ["green-before-done", "stop"],
    ["session-brief", "session-start"],
  ])("%s writes the raw event it received", (hook, eventName) => {
    repo = tempRepo({ "packages/a/src/a.ts": "export {};\n" });
    const stdin = recordedEvent(eventName, repo.root);
    runHook(`${hook}.mjs`, {
      root: repo.root,
      stdin,
      env: { GREEN_BEFORE_DONE_COMMANDS: pass },
    });
    const log = JSON.parse(
      readFileSync(join(repo.root, ".cache/hooks/events", `${hook}.last.json`), "utf8"),
    );
    expect(log.hook).toBe(hook);
    expect(log.raw).toBe(stdin);
  });
});
