// Helpers for the hook tests. Not a test file.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const REAL_ROOT = resolve(here, "../..");

/** A recorded event from scripts/hooks/events/, with $ROOT replaced by the repository root. */
export function recordedEvent(name, root) {
  return readFileSync(join(here, "events", `${name}.json`), "utf8").replaceAll("$ROOT", root);
}

/** Run a hook script as the agent would: event JSON on stdin, root and extras in the environment. */
export function runHook(script, { stdin = "", args = [], root, env = {} } = {}) {
  const run = spawnSync("node", [join(here, script), ...args], {
    input: stdin,
    encoding: "utf8",
    env: { ...process.env, FLATLINE_HOOK_ROOT: root, ...env },
  });
  return { code: run.status, stdout: run.stdout, stderr: withoutSandboxNoise(run.stderr) };
}

/** Node prints this line at start-up inside the macOS sandbox used by the agent. It is not hook output. */
function withoutSandboxNoise(text) {
  return text
    .split("\n")
    .filter((line) => !line.startsWith("ERROR: failed to copy trust settings"))
    .join("\n");
}

/** A throw-away git repository. Call dispose() when done. */
export function tempRepo(files = {}) {
  const root = mkdtempSync(join(tmpdir(), "hook-test-"));
  const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8" });
  git("init", "-q");
  git("config", "user.email", "noreply@test.invalid");
  git("config", "user.name", "test");
  git("config", "commit.gpgsign", "false");
  const write = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  for (const [path, content] of Object.entries(files)) write(path, content);
  return { root, git, write, dispose: () => rmSync(root, { recursive: true, force: true }) };
}
