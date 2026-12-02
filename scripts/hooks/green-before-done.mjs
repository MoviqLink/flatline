// Stop hook. Runs lint, typecheck and tests. On a failure it exits 1 with the command and the
// last 40 lines of its output, so the session continues until the workspace is green.
//
// Two guards keep it cheap and finite:
//   - It skips the run when nothing under packages/, apps/ or scripts/ changed since the last green run.
//   - The third failed stop in a row lets the session end (exit 0) and says so.
// State lives in .cache/hooks/green-before-done.json.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { git, logEvent, readStdin, repoRoot, stateDir } from "./lib.mjs";

export const MAX_FAILED_STOPS = 3;
const TAIL_LINES = 40;
const WATCHED = /^(packages|apps|scripts)\//;
const IGNORED = /(^|\/)(node_modules|dist|coverage)\//;

export const DEFAULT_COMMANDS = [
  ["npm run lint", ["npm", "run", "lint"]],
  ["npm run typecheck", ["npm", "run", "typecheck"]],
  ["npm test", ["npm", "test"]],
];

/** Commands to run. Tests replace them with GREEN_BEFORE_DONE_COMMANDS, a JSON array of [label, argv]. */
function commands() {
  const override = process.env.GREEN_BEFORE_DONE_COMMANDS;
  return override ? JSON.parse(override) : DEFAULT_COMMANDS;
}

/** Hash of the content of every watched file git would commit. */
export function fingerprint(root = repoRoot()) {
  const listed = git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
  });
  const deleted = new Set(git(["ls-files", "-z", "--deleted"], { cwd: root }).split("\0"));
  const paths = [...new Set(listed.split("\0"))]
    .filter((p) => p && WATCHED.test(p) && !IGNORED.test(p) && !deleted.has(p))
    .sort();
  const hash = createHash("sha256");
  for (const path of paths) {
    hash
      .update(path)
      .update("\0")
      .update(readFileSync(join(root, path)))
      .update("\0");
  }
  return hash.digest("hex");
}

function statePath() {
  return join(stateDir(), "green-before-done.json");
}

function loadState() {
  try {
    return JSON.parse(readFileSync(statePath(), "utf8"));
  } catch {
    return { greenFingerprint: null, failedStops: 0 };
  }
}

function saveState(state) {
  mkdirSync(stateDir(), { recursive: true });
  writeFileSync(statePath(), JSON.stringify(state, null, 2));
}

/** Run the checks in order. Returns the first failure, or undefined when all pass. */
function runChecks(root) {
  for (const [label, argv] of commands()) {
    const run = spawnSync(argv[0], argv.slice(1), {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (run.status !== 0) {
      const lines = `${run.stdout ?? ""}${run.stderr ?? ""}`
        .split("\n")
        .filter((l) => l.trim() !== "");
      return { label, tail: lines.slice(-TAIL_LINES).join("\n") };
    }
  }
  return undefined;
}

/** Returns { code, message }. Exported for tests. */
export function decide(root = repoRoot()) {
  const state = loadState();
  const current = fingerprint(root);
  if (state.greenFingerprint === current) return { code: 0, message: "" };

  const failure = runChecks(root);
  if (!failure) {
    saveState({ greenFingerprint: current, failedStops: 0 });
    return { code: 0, message: "" };
  }

  const failedStops = (state.failedStops ?? 0) + 1;
  if (failedStops >= MAX_FAILED_STOPS) {
    saveState({ greenFingerprint: null, failedStops: 0 });
    return {
      code: 0,
      message: `green-before-done: "${failure.label}" still fails after ${failedStops} stops in a row. Letting the session end. The workspace is NOT green.\n${failure.tail}`,
    };
  }
  saveState({ greenFingerprint: null, failedStops });
  return {
    code: 1,
    message: `green-before-done: "${failure.label}" failed (stop ${failedStops} of ${MAX_FAILED_STOPS}). Fix it before finishing. Last ${TAIL_LINES} lines:\n${failure.tail}`,
  };
}

async function main() {
  logEvent("green-before-done", await readStdin());
  const { code, message } = decide();
  if (message) process.stderr.write(`${message}\n`);
  process.exit(code);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
