// Writer of `validation/scoreboard.json` and `validation/SCOREBOARD.md` (Requirements 10.9, 26, 33,
// 40). Pure: it builds the body from the reports of this run, derives the headline from that body,
// and renders both files; `run.ts` does the writing. Nothing is typed by hand, and no IODA or
// RIPEstat payload is written, only figures computed from it and the reference figures they were
// compared with.
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { DetectorReport } from "./detector-report.ts";
import type { GateReport } from "./gate.ts";
import type { RetrievalRecord } from "./retrieval-record.ts";
import { calibrationSummary, falseAlarmVerdict } from "./scoreboard-calibration.ts";
import type { CalibrationSummary, FalseAlarmVerdict } from "./scoreboard-calibration.ts";
import { buildHeadline } from "./scoreboard-headline.ts";
import type { Headline } from "./scoreboard-headline.ts";
import { renderMarkdown } from "./scoreboard-markdown.ts";
import { SCRIPT } from "./scoreboard-script.ts";

export { renderMarkdown, SCRIPT };

export interface ScoreboardBody {
  readonly generatedBy: {
    readonly script: string;
    readonly inputs: readonly string[];
    /** The version of the engine package that ran. */
    readonly engineVersion: string;
  };
  readonly settingsHash: string;
  readonly result: GateReport["outcome"]["result"];
  readonly exitCode: number;
  readonly counts: GateReport["outcome"]["counts"];
  readonly referenceGate: GateReport["referenceGate"];
  readonly structural: GateReport["structural"];
  readonly requiredMissing: GateReport["requiredMissing"];
  readonly notRunFiles: GateReport["notRunFiles"];
  readonly mismatches: GateReport["mismatches"];
  readonly earlierWeekControls: GateReport["earlierWeekControls"];
  readonly iodaControls: GateReport["iodaControls"];
  readonly gridWitnessEvents: GateReport["gridWitnessEvents"];
  readonly gridFixtures: GateReport["gridFixtures"];
  /** Absent when the run was made without the detector (a test without fixtures). */
  readonly calibration?: CalibrationSummary;
  readonly falseAlarmVerdict?: FalseAlarmVerdict;
  readonly detector?: DetectorReport;
  /** The credit line of every source that contributed, as the witness registry writes it. */
  readonly creditLines: readonly string[];
}

export interface Scoreboard extends ScoreboardBody {
  /** Read first; the lab's scoreboard tool returns it as it is. */
  readonly headline: Headline;
}

/** The credit lines of the sources whose fixtures were read, in registry order. */
export function creditLinesFor(inputs: readonly string[]): string[] {
  return WITNESS_REGISTRY.filter((e) => inputs.some((p) => p.startsWith(`fixtures/${e.id}/`))).map(
    (e) => e.creditLine,
  );
}

export function buildBody(
  report: GateReport,
  settingsHash: string,
  engineVersion: string,
  detector?: DetectorReport,
): ScoreboardBody {
  const target = detector?.calibration.falseAlarmTarget;
  return {
    generatedBy: { script: SCRIPT, inputs: report.inputs, engineVersion },
    settingsHash,
    result: report.outcome.result,
    exitCode: report.outcome.exitCode,
    counts: report.outcome.counts,
    referenceGate: report.referenceGate,
    structural: report.structural,
    requiredMissing: report.requiredMissing,
    notRunFiles: report.notRunFiles,
    mismatches: report.mismatches,
    earlierWeekControls: report.earlierWeekControls,
    iodaControls: report.iodaControls,
    gridWitnessEvents: report.gridWitnessEvents,
    gridFixtures: report.gridFixtures,
    ...(detector === undefined || target === undefined
      ? {}
      : {
          calibration: calibrationSummary(detector),
          falseAlarmVerdict: falseAlarmVerdict(
            detector.detector.accounting.falseAlarms.confirmed,
            target,
          ),
          detector,
        }),
    creditLines: creditLinesFor(report.inputs),
  };
}

export function buildScoreboard(
  report: GateReport,
  settingsHash: string,
  retrieval: RetrievalRecord,
  detector?: DetectorReport,
  engineVersion = "unknown",
): Scoreboard {
  const body = buildBody(report, settingsHash, engineVersion, detector);
  const { generatedBy, settingsHash: hash, result, ...rest } = body;
  return {
    generatedBy,
    settingsHash: hash,
    result,
    headline: buildHeadline(body, retrieval),
    ...rest,
  };
}

export function renderJson(scoreboard: Scoreboard): string {
  return `${JSON.stringify(scoreboard, null, 2)}\n`;
}
