// One run of `npm run validate`, with its file system, clock and writer as arguments so that a test
// can run it on a fake file system. Exit codes: 0 pass or partial, 1 mismatch or a committed
// earlier-week file absent, 2 adapter error, structural failure or crash (design, "Exit codes").
import type { FixtureFs } from "./fixture-discovery.ts";
import { runGate } from "./gate.ts";
import type { DetectorReport } from "./detector-report.ts";
import type { RetrievalRecord } from "./retrieval-record.ts";
import { buildScoreboard, renderJson, renderMarkdown } from "./scoreboard.ts";
import { README_FILE, renderReadmeBlock, replaceBlock, shortEventNames } from "./readme-block.ts";
import { renderStatisticsTable, TABLE_FILE } from "./statistics-table-writer.ts";

export interface RunDeps {
  readonly fs: FixtureFs;
  /** Writes a text file at a repository-relative path. Only `validation/` is ever asked for. */
  readonly write: (path: string, text: string) => void;
  /** When the fixtures of each source were retrieved. Never the clock of the run. */
  readonly retrieval: RetrievalRecord;
  /** The version of the engine package, which identifies the run without a time. */
  readonly engineVersion?: string;
  readonly settingsHash: () => string;
  /** Text of a repository file, for the README block. A test without a README leaves it out. */
  readonly readText?: (path: string) => string;
  /** The detector run of task 26; a test without fixtures leaves it out. */
  readonly detector?: (fs: FixtureFs) => DetectorReport;
}

export interface RunSummary {
  readonly exitCode: 0 | 1 | 2;
  readonly stdout: readonly string[];
  readonly stderr: readonly string[];
}

export const OUTPUT_FILES = ["validation/scoreboard.json", "validation/SCOREBOARD.md"] as const;

const MAX_LISTED = 40;

export function validate(deps: RunDeps): RunSummary {
  const stdout: string[] = [];
  const stderr: string[] = [];
  try {
    const report = runGate(deps.fs);
    const detector = deps.detector?.(deps.fs);
    const scoreboard = buildScoreboard(
      report,
      deps.settingsHash(),
      deps.retrieval,
      detector,
      deps.engineVersion,
    );
    const json = renderJson(scoreboard);
    const markdown = renderMarkdown(scoreboard);
    // A run that could not start must not replace the table of the last good run with an empty one.
    const table = report.structural.length === 0 ? renderStatisticsTable(report) : undefined;
    let tableNote: string | undefined;
    let readme: string | undefined;
    if (deps.readText !== undefined) {
      const names = deps.fs.exists("catalog/index.json")
        ? shortEventNames(deps.fs.readJson("catalog/index.json"))
        : {};
      const block = renderReadmeBlock(scoreboard, names);
      const current = deps.readText(README_FILE);
      const next = replaceBlock(current, block);
      if (next === null) {
        stderr.push(`${README_FILE}: the scoreboard markers are missing or not one pair`);
        return { exitCode: 2, stdout, stderr };
      }
      if (next !== current) readme = next;
    }
    try {
      deps.write(OUTPUT_FILES[0], json);
      deps.write(OUTPUT_FILES[1], markdown);
      if (readme !== undefined) deps.write(README_FILE, readme);
      if (table !== undefined) {
        deps.write(TABLE_FILE, table);
        tableNote = `wrote ${TABLE_FILE} (${(table.length / 1024).toFixed(1)} KB)`;
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      stderr.push(`cannot write the scoreboard: ${reason}`);
      return { exitCode: 2, stdout, stderr };
    }

    const c = report.outcome.counts;
    stdout.push(
      `acceptance gate: ${report.outcome.result}`,
      `comparisons: ${String(c.pass)} pass, ${String(c.fail)} fail, ${String(c.not_run)} not run, ${String(c.adapter_error)} adapter error`,
    );
    for (const s of report.structural) stderr.push(`structural: ${s}`);
    for (const f of report.requiredMissing) stderr.push(`required file absent: ${f}`);
    const bad = [
      ...report.referenceGate.events.flatMap((g) => g.comparisons),
      ...report.referenceGate.control,
      ...report.referenceGate.earlierWeeks,
      ...report.referenceGate.iberiaWitnesses,
    ].filter((r) => r.status === "fail" || r.status === "adapter_error");
    for (const r of bad.slice(0, MAX_LISTED)) {
      stderr.push(
        r.status === "fail"
          ? `mismatch: ${r.path} expected ${JSON.stringify(r.expected)} computed ${JSON.stringify(r.computed)}`
          : `adapter error: ${r.path}: ${r.detail ?? ""}`,
      );
    }
    if (bad.length > MAX_LISTED) stderr.push(`... and ${String(bad.length - MAX_LISTED)} more`);
    if (report.notRunFiles.length > 0) {
      stdout.push(
        `not run, ${String(report.notRunFiles.length)} fixtures absent (see validation/SCOREBOARD.md)`,
      );
      for (const f of report.notRunFiles.slice(0, MAX_LISTED)) stdout.push(`  absent: ${f}`);
      if (report.notRunFiles.length > MAX_LISTED) {
        stdout.push(`  ... and ${String(report.notRunFiles.length - MAX_LISTED)} more`);
      }
    }
    stdout.push(`wrote ${OUTPUT_FILES.join(" and ")}`);
    if (detector !== undefined) {
      stdout.push(
        `detector run: ${String(detector.detector.figures["eventsDetectedAtWatch"])} of 13 events at watch, ${String(detector.detector.figures["eventsDetectedAtConfirmed"])} at confirmed`,
      );
      if (scoreboard.falseAlarmVerdict !== undefined) {
        stdout.push(`confirmed false-alarm target: ${scoreboard.falseAlarmVerdict.verdict}`);
      }
      if (!detector.calibration.matchesCommitted) {
        stderr.push(
          "calibration: the committed onsetCalibrationFactor is not the one the calibration windows give",
        );
      }
      for (const e of detector.errors.slice(0, MAX_LISTED)) stderr.push(`detector error: ${e}`);
    }
    if (tableNote !== undefined) stdout.push(tableNote);
    return { exitCode: report.outcome.exitCode, stdout, stderr };
  } catch (error) {
    const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
    stderr.push(`validate crashed: ${message}`);
    return { exitCode: 2, stdout, stderr };
  }
}
