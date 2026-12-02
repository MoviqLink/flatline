// Section 2 of `validation/SCOREBOARD.md`: the acceptance gate (Requirements 10.5, 10.6, 10.8).
import type { ComparisonResult, Status } from "./compare.ts";
import type { ScoreboardBody } from "./scoreboard.ts";

const STATUSES: readonly Status[] = ["pass", "fail", "not_run", "adapter_error"];

function row(label: string, results: readonly ComparisonResult[]): string {
  const c: Record<Status, number> = { pass: 0, fail: 0, not_run: 0, adapter_error: 0 };
  for (const r of results) c[r.status] += 1;
  return `| ${label} | ${STATUSES.map((s) => String(c[s])).join(" | ")} |`;
}

const show = (v: unknown): string => (typeof v === "string" ? v : JSON.stringify(v));

export function renderGate(sb: ScoreboardBody): string[] {
  const gate = sb.referenceGate;
  const lines: string[] = [
    "## Acceptance gate",
    "",
    "| Group | pass | fail | not run | adapter error |",
    "| --- | --- | --- | --- | --- |",
    ...gate.events.map((g) => row(`Event ${g.event}`, g.comparisons)),
    row("Control zones (`expected.json` control)", gate.control),
    row("Earlier-week controls (`earlier-weeks.json`)", gate.earlierWeeks),
    row("Iberian heartbeat and grid (`iberia-witnesses.json`)", gate.iberiaWitnesses),
    "",
    gate.otherWitnessesNote,
    "",
    "Earlier-week zones are not Control_Zones: the two sets are kept apart here and in the JSON.",
    "",
  ];
  if (sb.structural.length > 0) {
    lines.push("### Structural failures", "", ...sb.structural.map((s) => `- ${s}`), "");
  }
  if (sb.requiredMissing.length > 0) {
    lines.push(
      "### Committed earlier-week files that are absent (fail the gate)",
      "",
      ...sb.requiredMissing.map((f) => `- \`${f}\``),
      "",
    );
  }
  const errors = [
    ...gate.events.flatMap((g) => g.comparisons),
    ...gate.control,
    ...gate.earlierWeeks,
    ...gate.iberiaWitnesses,
  ].filter((r) => r.status === "adapter_error");
  if (errors.length > 0) {
    lines.push(
      "### Adapter errors",
      "",
      ...errors.map((r) => `- \`${r.path}\`: ${r.detail ?? ""}`),
      "",
    );
  }
  lines.push("### Mismatches", "");
  if (sb.mismatches.length === 0) lines.push("None.", "");
  else {
    lines.push(
      "| Path | Expected | Computed | Tolerance |",
      "| --- | --- | --- | --- |",
      ...sb.mismatches.map(
        (m) => `| \`${m.path}\` | ${show(m.expected)} | ${show(m.computed)} | ${m.tolerance} |`,
      ),
      "",
    );
  }
  lines.push("### Not run", "");
  if (sb.notRunFiles.length === 0) lines.push("Nothing was left out for a missing fixture.", "");
  else {
    lines.push(
      "Comparisons that could not be attempted because these fixtures are absent. They are not",
      "counted as passed.",
      "",
      ...sb.notRunFiles.map((f) => `- \`${f}\``),
      "",
    );
  }
  return lines;
}

/** The earlier-week list and the grid witnesses found by name, part of section 10 and section 3. */
export function renderGridWitnesses(sb: ScoreboardBody): string[] {
  const lines = ["### Grid witnesses found by name", ""];
  if (sb.gridFixtures.length === 0) return [...lines, "No Event has a grid fixture.", ""];
  for (const g of sb.gridFixtures) {
    const files = [
      ...g.publicPower.map((p) => ({ path: p.path, compared: p.compared })),
      ...(g.frequency === null ? [] : [g.frequency]),
      ...(g.demand === null ? [] : [g.demand]),
    ];
    lines.push(
      `- ${g.event}: ${files.map((f) => `\`${f.path}\` (${f.compared ? "compared" : "no reference target, not compared"})`).join(", ")}`,
    );
  }
  return [...lines, ""];
}
