// Shared helpers for the agent hooks in .kiro/hooks/. Node only, no dependencies, no network.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Repository root. Tests point it at a temporary repository with FLATLINE_HOOK_ROOT. */
export function repoRoot() {
  return (
    process.env.FLATLINE_HOOK_ROOT ?? resolve(dirname(fileURLToPath(import.meta.url)), "../..")
  );
}

/** State and event logs live here. It is git-ignored (.cache/). */
export function stateDir() {
  return join(repoRoot(), ".cache", "hooks");
}

/** Read all of stdin as text. Returns "" when stdin is a terminal or closes empty. */
export async function readStdin() {
  if (process.stdin.isTTY) return "";
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

/** Parse the event JSON. Returns undefined when it is empty or not an object. */
export function parseEvent(raw) {
  try {
    const value = JSON.parse(raw);
    return value !== null && typeof value === "object" ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Keep the last raw event of a hook in .cache/hooks/events/<hook>.last.json, so the real shape
 * can be read after a session. Best effort: a logging failure never changes a hook's verdict.
 */
export function logEvent(hook, raw, extra = {}) {
  try {
    const dir = join(stateDir(), "events");
    mkdirSync(dir, { recursive: true });
    const record = { hook, argv: process.argv.slice(2), raw: raw.slice(0, 4000), ...extra };
    writeFileSync(join(dir, `${hook}.last.json`), JSON.stringify(record, null, 2));
  } catch {
    /* ignore */
  }
}

/** Run git in the repository and return stdout. */
export function git(args, options = {}) {
  return execFileSync("git", args, {
    cwd: repoRoot(),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
    ...options,
  });
}

/** Files git would commit: tracked and untracked, ignore rules applied, deletions removed. */
export function committableFiles() {
  const out = git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
  const deleted = new Set(git(["ls-files", "-z", "--deleted"]).split("\0").filter(Boolean));
  return [...new Set(out.split("\0").filter(Boolean))].filter((p) => !deleted.has(p)).sort();
}
