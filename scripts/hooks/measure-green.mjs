// Measures the full check that the green-before-done hook runs (npm run lint, npm run typecheck,
// npm test, in that order) three times in a row from the repository root, and derives the hook
// timeout from it: max(180, ceil(3 x slowest run)) seconds.
//
// Writes scripts/hooks/green-before-done.timing.json, sets `timeout` in
// .kiro/hooks/green-before-done.json and prints a Markdown table for docs/KIRO.md.
// A failing command stops the measurement: a red tree is not measured. Never run from npm test.
//
// Usage: node scripts/hooks/measure-green.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_COMMANDS } from "./green-before-done.mjs";
import { repoRoot } from "./lib.mjs";

export const RUNS = 3;
export const MIN_TIMEOUT_SECONDS = 180;

export const timeoutFor = (slowestSeconds) =>
  Math.max(MIN_TIMEOUT_SECONDS, Math.ceil(3 * slowestSeconds));

function fullCheck(root) {
  const start = performance.now();
  for (const [label, argv] of DEFAULT_COMMANDS) {
    // FLATLINE_MEASURING skips the tests that compare the hook timeout with this measurement,
    // so the measurement does not depend on its own output.
    const run = spawnSync(argv[0], argv.slice(1), {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, FLATLINE_MEASURING: "1" },
    });
    if (run.status !== 0) {
      process.stderr.write(`${run.stdout ?? ""}${run.stderr ?? ""}\n`);
      throw new Error(`"${label}" failed; a red tree is not measured.`);
    }
  }
  return Math.round((performance.now() - start) / 100) / 10;
}

function main() {
  const root = repoRoot();
  const runsSeconds = [];
  for (let i = 0; i < RUNS; i++) {
    runsSeconds.push(fullCheck(root));
    process.stdout.write(`run ${i + 1}: ${runsSeconds[i].toFixed(1)} s\n`);
  }
  const slowestSeconds = Math.max(...runsSeconds);
  const timeoutSeconds = timeoutFor(slowestSeconds);

  const timingFile = join(root, "scripts/hooks/green-before-done.timing.json");
  const timing = {
    generatedBy: "node scripts/hooks/measure-green.mjs",
    command: DEFAULT_COMMANDS.map(([label]) => label).join(" && "),
    measuredAt: new Date().toISOString(),
    runsSeconds,
    slowestSeconds,
    timeoutSeconds,
  };
  writeFileSync(timingFile, `${JSON.stringify(timing, null, 2)}\n`);

  const hookFile = join(root, ".kiro/hooks/green-before-done.json");
  const hooks = JSON.parse(readFileSync(hookFile, "utf8"));
  const hook = hooks.hooks.find((h) => h.name === "green-before-done");
  hook.timeout = timeoutSeconds;
  writeFileSync(hookFile, `${JSON.stringify(hooks, null, 2)}\n`);

  execFileSync(join(root, "node_modules/.bin/prettier"), ["--write", timingFile, hookFile], {
    cwd: root,
    stdio: "ignore",
  });

  const rows = runsSeconds.map((s, i) => `| Run ${i + 1} | ${s.toFixed(1)} s |`);
  process.stdout.write(
    [
      "",
      "| Full check | Time |",
      "| --- | --- |",
      ...rows,
      `| Slowest | ${slowestSeconds.toFixed(1)} s |`,
      `| Timeout, max(180, ceil(3 x slowest)) | ${timeoutSeconds} s |`,
      "",
    ].join("\n"),
  );
}

main();
