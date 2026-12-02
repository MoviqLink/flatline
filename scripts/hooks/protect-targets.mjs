// PreToolUse hook. Blocks writes to the acceptance targets and the rules.
// Exit 2 with one line on STDERR blocks the tool call and returns that line to the agent.
// Everything else exits 0.
import { isAbsolute, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { logEvent, parseEvent, readStdin, repoRoot } from "./lib.mjs";

const PROTECTED_PREFIXES = ["reference/", "fixtures/ripe-atlas/", ".kiro/steering/"];
const PROTECTED_FILES = ["docs/sources.md", "license"];

/** Tool names that write or delete files. Kept in step with the matcher in .kiro/hooks/protect-targets.json. */
export const WRITE_TOOLS =
  /^(fs_write|write|fsWrite|fsAppend|str_replace|strReplace|edit|multiEdit|delete|deleteFile|create)$/;

const PATH_KEYS = ["path", "file_path", "filePath", "file", "target", "targetFile", "destination"];

function collectPaths(input) {
  const found = [];
  if (input === null || typeof input !== "object") return found;
  for (const key of PATH_KEYS) {
    const value = input[key];
    if (typeof value === "string") found.push(value);
  }
  for (const key of ["paths", "files"]) {
    const value = input[key];
    if (Array.isArray(value)) found.push(...value.filter((v) => typeof v === "string"));
  }
  return found;
}

/** Path relative to the repository root, lower-case (macOS volumes are case-insensitive). */
function repoRelative(path, cwd, root) {
  const absolute = isAbsolute(path) ? path : resolve(cwd, path);
  return relative(root, resolve(absolute)).split("\\").join("/").toLowerCase();
}

/** Returns the reason a write must be blocked, or undefined when it may proceed. */
export function blockReason(event, root = repoRoot()) {
  if (!event || typeof event.tool_name !== "string" || !WRITE_TOOLS.test(event.tool_name))
    return undefined;
  const cwd = typeof event.cwd === "string" ? event.cwd : root;
  for (const path of collectPaths(event.tool_input)) {
    const rel = repoRelative(path, cwd, root);
    if (rel.startsWith("../") || rel === "..") continue;
    const prefix = PROTECTED_PREFIXES.find((p) => rel.startsWith(p));
    if (prefix || PROTECTED_FILES.includes(rel)) {
      const target = prefix ?? rel;
      return `Blocked: ${rel} is protected (${target}). These files are acceptance targets and rules; do not change them to make a check pass.`;
    }
  }
  return undefined;
}

async function main() {
  const raw = await readStdin();
  logEvent("protect-targets", raw);
  const reason = blockReason(parseEvent(raw));
  if (reason) {
    process.stderr.write(`${reason}\n`);
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
