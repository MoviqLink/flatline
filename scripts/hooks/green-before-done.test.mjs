import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { recordedEvent, runHook, tempRepo } from "./testkit.mjs";

const pass = JSON.stringify([["step one", ["node", "-e", "0"]]]);
const fail = JSON.stringify([
  ["step one", ["node", "-e", "0"]],
  [
    "npm run broken",
    ["node", "-e", "for (let i = 1; i <= 100; i++) console.log('line ' + i); process.exit(1)"],
  ],
]);

let repo;
afterEach(() => repo?.dispose());

const stop = (commands) =>
  runHook("green-before-done.mjs", {
    root: repo.root,
    stdin: recordedEvent("stop", repo.root),
    env: { GREEN_BEFORE_DONE_COMMANDS: commands },
  });
const state = () =>
  JSON.parse(readFileSync(join(repo.root, ".cache/hooks/green-before-done.json"), "utf8"));

describe("green-before-done", () => {
  it("passes and records the green state when every command passes", () => {
    repo = tempRepo({ "packages/a/src/a.ts": "export {};\n" });
    expect(stop(pass).code).toBe(0);
    expect(state().failedStops).toBe(0);
    expect(state().greenFingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it("exits 1 with the command and only the last 40 lines", () => {
    repo = tempRepo({ "packages/a/src/a.ts": "export {};\n" });
    const result = stop(fail);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("npm run broken");
    expect(result.stderr).toContain("line 100");
    expect(result.stderr).not.toContain("line 55\n");
    const body = result.stderr.split("\n").filter((l) => /^line \d+$/.test(l));
    expect(body.length).toBeLessThanOrEqual(40);
    expect(body.length).toBeGreaterThanOrEqual(30); // a few lines may be start-up noise from the sandbox
  });

  it("skips the run when nothing watched changed since the last green run", () => {
    repo = tempRepo({ "packages/a/src/a.ts": "export {};\n" });
    expect(stop(pass).code).toBe(0);
    expect(stop(fail).code).toBe(0); // would fail if it ran
    repo.write("docs/note.md", "unwatched change\n");
    expect(stop(fail).code).toBe(0);
  });

  it("runs again once a file under packages/, apps/ or scripts/ changes", () => {
    repo = tempRepo({ "packages/a/src/a.ts": "export {};\n" });
    expect(stop(pass).code).toBe(0);
    repo.write("scripts/x.mjs", "export {};\n");
    expect(stop(fail).code).toBe(1);
  });

  it("ignores dist and node_modules inside watched folders", () => {
    repo = tempRepo({ "packages/a/src/a.ts": "export {};\n", ".gitignore": "" });
    expect(stop(pass).code).toBe(0);
    repo.write("packages/a/dist/a.js", "built\n");
    repo.write("packages/a/node_modules/m/i.js", "dep\n");
    expect(stop(fail).code).toBe(0);
  });

  it("lets the session end on the third failed stop in a row, and says so", () => {
    repo = tempRepo({ "packages/a/src/a.ts": "export {};\n" });
    expect(stop(fail).code).toBe(1);
    expect(state().failedStops).toBe(1);
    expect(stop(fail).code).toBe(1);
    const third = stop(fail);
    expect(third.code).toBe(0);
    expect(third.stderr).toContain("3 stops in a row");
    expect(third.stderr).toContain("NOT green");
    expect(state().failedStops).toBe(0);
  });

  it("resets the failure count after a green run", () => {
    repo = tempRepo({ "packages/a/src/a.ts": "export {};\n" });
    expect(stop(fail).code).toBe(1);
    expect(stop(fail).code).toBe(1);
    repo.write("packages/a/src/b.ts", "export {};\n");
    expect(stop(pass).code).toBe(0);
    repo.write("packages/a/src/c.ts", "export {};\n");
    expect(stop(fail).code).toBe(1);
    expect(state().failedStops).toBe(1);
  });

  it("keeps its state under .cache/hooks/", () => {
    repo = tempRepo({ "packages/a/src/a.ts": "export {};\n" });
    stop(pass);
    expect(existsSync(join(repo.root, ".cache/hooks/green-before-done.json"))).toBe(true);
  });
});
