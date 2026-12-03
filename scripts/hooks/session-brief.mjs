// SessionStart hook. Prints at most 15 lines for the agent: the last commit, each spec with
// tasks done over total, and the headline of validation/scoreboard.json when it exists.
// Nothing is typed by hand: every figure is read from git or from a file.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { git, logEvent, readStdin, repoRoot } from "./lib.mjs";

const MAX_LINES = 15;

function lastCommit() {
  try {
    const line = git(["log", "-1", "--format=%h %cs %s"]).trim();
    return line ? `Last commit: ${line}` : "Last commit: none";
  } catch {
    return "Last commit: none";
  }
}

/** Count `- [x]` and `- [ ]` task lines (also `- [ ]*` optional ones and indented sub-tasks). */
export function countTasks(markdown) {
  let done = 0;
  let total = 0;
  for (const line of markdown.split("\n")) {
    const m = /^\s*[-*]\s+\[([ xX-])\]/.exec(line);
    if (!m) continue;
    total += 1;
    if (m[1] === "x" || m[1] === "X") done += 1;
  }
  return { done, total };
}

function specLines(root) {
  const dir = join(root, ".kiro", "specs");
  if (!existsSync(dir)) return ["Specs: none"];
  const names = readdirSync(dir)
    .filter((n) => statSync(join(dir, n)).isDirectory())
    .sort();
  if (names.length === 0) return ["Specs: none"];
  return names.map((name) => {
    const tasks = join(dir, name, "tasks.md");
    if (!existsSync(tasks)) return `Spec ${name}: no tasks.md yet`;
    const { done, total } = countTasks(readFileSync(tasks, "utf8"));
    return `Spec ${name}: ${done}/${total} tasks done`;
  });
}

const finite = (x) => typeof x === "number" && Number.isFinite(x);

/** The summary of the headline object `npm run validate` writes, or null when a field is missing. */
function headlineSummary(h) {
  if (typeof h !== "object" || h === null) return null;
  const watch = h.eventsDetectedAtWatch?.value;
  const total = h.eventsTotal?.value;
  const confirmed = h.eventsDetectedAtConfirmed?.value;
  const verdict = h.falseAlarmTarget?.verdict;
  if (![watch, total, confirmed].every(finite)) return null;
  if (typeof h.gateStatus !== "string" || typeof verdict !== "string") return null;
  return `Scoreboard: gate ${h.gateStatus}, ${watch} of ${total} events at watch, ${confirmed} at confirmed, false-alarm target: ${verdict}`;
}

function scoreboardLine(root) {
  const file = join(root, "validation", "scoreboard.json");
  if (!existsSync(file)) return "Scoreboard: not generated yet (npm run validate)";
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    const headline = data?.headline;
    if (typeof headline === "string" && headline) return `Scoreboard: ${headline}`;
    const summary = headlineSummary(headline);
    if (summary !== null) return summary;
    return "Scoreboard: validation/scoreboard.json has no headline field";
  } catch {
    return "Scoreboard: validation/scoreboard.json is not valid JSON";
  }
}

export function brief(root = repoRoot()) {
  const lines = [lastCommit(), ...specLines(root), scoreboardLine(root)];
  if (lines.length > MAX_LINES) {
    const kept = lines.slice(0, MAX_LINES - 1);
    kept.push(`... ${lines.length - kept.length} more lines omitted`);
    return kept;
  }
  return lines;
}

async function main() {
  logEvent("session-brief", await readStdin());
  process.stdout.write(`${brief().join("\n")}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
