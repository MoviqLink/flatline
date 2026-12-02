// PostFileSave hook. Runs ESLint on the saved .ts or .tsx file and prints what it finds.
// The file path comes from argv[2] (the hook command passes {{filePath}}) or, failing that,
// from the event JSON on stdin. Exit 1 when ESLint reports a problem, 0 otherwise.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { logEvent, parseEvent, readStdin, repoRoot } from "./lib.mjs";

const LINTABLE = /\.tsx?$/;

export function filePathOf(argv, event) {
  if (argv[0]) return argv[0];
  const input = event?.tool_input ?? event;
  for (const key of ["filePath", "file_path", "path", "file"]) {
    if (typeof input?.[key] === "string") return input[key];
  }
  return undefined;
}

async function main() {
  const raw = await readStdin();
  logEvent("lint-on-save", raw);
  const root = repoRoot();
  const given = filePathOf(process.argv.slice(2), parseEvent(raw));
  if (!given || !LINTABLE.test(given)) return;
  const absolute = isAbsolute(given) ? given : resolve(root, given);
  if (!existsSync(absolute)) return;
  const rel = relative(root, absolute);
  const eslint = join(root, "node_modules", ".bin", "eslint");
  const run = spawnSync(eslint, ["--no-warn-ignored", rel], {
    cwd: root,
    encoding: "utf8",
  });
  const output = `${run.stdout ?? ""}${run.stderr ?? ""}`.trim();
  if (run.status !== 0) {
    process.stderr.write(`ESLint reports problems in ${rel}:\n${output}\n`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
