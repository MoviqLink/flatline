// The headline in plain text, the same figures as the `headline` object, each with its unit and its
// certainty label (Requirement 40.12). Every number is read from the headline of this run.
import type { Headline, RateFigure, ScoreboardFact } from "./scoreboard-headline.ts";

export const fmt = (x: number): string => (Number.isInteger(x) ? String(x) : x.toFixed(3));

export function factText(f: ScoreboardFact): string {
  const sources = f.sourceId.length > 0 ? f.sourceId.join(", ") : "no source";
  return `${fmt(f.value)} ${f.unit} (${f.certainty}; source ${sources}; observed until ${f.observedAt})`;
}

const orNot = (f: ScoreboardFact | "not run" | "not defined"): string =>
  typeof f === "string" ? f : factText(f);

/** A rate always carries its alarms, its zone-hours and its exact limit (Requirement 26.7, 26.8). */
export function rateFigureText(r: RateFigure | "not run"): string {
  if (r === "not run") return "not run (no control zone-hours)";
  const head = r.isUpperBound
    ? `no alarm seen, so the figure is the 95 % upper limit ${fmt(r.rate.value)}`
    : `estimate ${fmt(r.rate.value)}, 95 % upper limit ${fmt(r.upperLimit95.value)}`;
  const flag = r.boundedNotVerified ? ", bounded but not verified" : "";
  return `${fmt(r.alarms.value)} alarms in ${fmt(r.zoneHours.value)} zone-hours: ${head} ${r.rate.unit} (${r.rate.certainty}, exact one-sided Poisson)${flag}`;
}

export function renderHeadline(h: Headline): string[] {
  const lines = [
    "## Headline",
    "",
    `- Reference gate: **${h.gateStatus}**`,
    `- Settings hash: \`${h.settingsHash}\``,
    `- Events detected at watch: ${orNot(h.eventsDetectedAtWatch)}, of ${orNot(h.eventsTotal)}`,
    `- Events detected at confirmed: ${orNot(h.eventsDetectedAtConfirmed)}, of ${orNot(h.eventsTotal)}`,
    `- Median delay to watch from the verified onset: ${orNot(h.medianDelaySecondsToWatch)}`,
    `- Median delay to confirmed from the verified onset: ${orNot(h.medianDelaySecondsToConfirmed)}`,
    `- False alarms, watch: ${rateFigureText(h.falseAlarmsWatch)}`,
    `- False alarms, confirmed: ${rateFigureText(h.falseAlarmsConfirmed)}`,
    `- False alarms, confirmed, zone-windows with two or more Blocks: ${rateFigureText(h.falseAlarmsConfirmedTwoOrMoreBlocks)}`,
    `- False blackout alarms (confirmed of kind electrical in a control): ${orNot(h.falseBlackoutAlarms)}`,
    `- Control zone-hours: ${orNot(h.controlZoneHours)}; with two or more Blocks: ${orNot(h.controlZoneHoursTwoOrMoreBlocks)}`,
    `- Events with a grid witness: ${orNot(h.eventsWithGridWitness)}`,
  ];
  const c = h.calibration;
  if (c === "not run") lines.push("- Calibration factor: not run");
  else {
    lines.push(
      `- Calibration factor: ${factText(c.factor)}, resting on ${factText(c.zoneHours)} and ${factText(c.crossings)} of the level that fixed it (budget ${fmt(c.crossingBudget.value)} ${c.crossingBudget.unit})`,
      `- ${c.baselineSentence}`,
    );
  }
  lines.push(
    h.falseAlarmTarget === "not run"
      ? "- Target of the confirmed false-alarm rate: not run"
      : `- Target of the confirmed false-alarm rate: **${h.falseAlarmTarget.verdict}**. ${h.falseAlarmTarget.statement}`,
    "",
  );
  return lines;
}
