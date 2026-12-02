// Section 4 of `validation/SCOREBOARD.md`: the control accounting and the false alarms
// (Requirements 26.6 to 26.9, 40.1 to 40.8). Each count is printed with its zone-hours and its
// exact 95 % upper limit; a bare rate is never shown.
import { rateText } from "./detector-markdown.ts";
import type { ScoreboardBody } from "./scoreboard.ts";

export function renderFalseAlarms(sb: ScoreboardBody): string[] {
  const d = sb.detector;
  if (d === undefined) return ["## False alarms", "", "Not run: the detector did not run.", ""];
  const a = d.detector.accounting;
  const fa = a.falseAlarms;
  const m = a.measurement;
  const lines = [
    "## False alarms",
    "",
    m.two + m.threeOrMore === 0
      ? "The controls could not raise confirmed: no control zone-hour had data from two or more independent Blocks."
      : `Of ${String(m.total)} control zone-hours, ${String(fa.confirmedTwoOrMoreBlocks.zoneHours)} had data from two or more independent Blocks. Zone-hours with fewer Blocks could not reach confirmed.`,
    "",
    `Control zone-hours by the number of Blocks with data (0, 1, 2, 3 or more): ${String(m.zero)}, ${String(m.one)}, ${String(m.two)}, ${String(m.threeOrMore)}. With a grid witness: ${String(m.withGridWitness)}.`,
    "",
    `Event-window controls: ${String(a.eventWindowControls.total)} zone-hours. Earlier week 1: ${String(a.earlierWeek1.total)} zone-hours, of which in Affected_Zones: ${String(fa.inAffectedZones.watch)} watch and ${String(fa.inAffectedZones.confirmed)} confirmed alarms.`,
    "",
    `- watch: ${rateText(fa.watch)}`,
    `- confirmed: ${rateText(fa.confirmed)}`,
    `- confirmed, zone-windows with two or more Blocks: ${rateText(fa.confirmedTwoOrMoreBlocks)}`,
    `- confirmed, kind electrical (false blackout alarms): ${rateText(fa.confirmedByKind.electrical)}`,
    `- confirmed, kind internet_disruption: ${rateText(fa.confirmedByKind.internet_disruption)}`,
    `- confirmed, kind undetermined: ${rateText(fa.confirmedByKind.undetermined)}`,
    "",
    `False blackout alarms: ${String(fa.falseBlackoutAlarms)}.`,
    "",
  ];
  if (sb.falseAlarmVerdict !== undefined) {
    lines.push("### Against the target", "", sb.falseAlarmVerdict.statement, "");
  }
  if (a.inconsistent.length > 0) {
    lines.push(
      `Inconsistent windows (one Block with a confirmed): ${a.inconsistent.join(", ")}.`,
      "",
    );
  }
  lines.push(
    `### Every confirmed in a control (${String(a.confirmedList.length)})`,
    "",
    a.confirmedListNote,
    "",
    "| Event | Week | Country | Affected in event | Group | Kind | Blocks |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...a.confirmedList.map(
      (e) =>
        `| ${e.event} | ${String(e.week)} | ${e.country} | ${e.affectedInEvent ? "yes" : "no"} | ${e.group} | ${e.kind} | ${e.blocks.join(", ") || "none"} |`,
    ),
    "",
    "The calibration of the onset threshold is described in the section on calibration and measurement windows.",
    "",
  );
  return lines;
}
