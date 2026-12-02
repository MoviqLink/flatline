// Sections 3 to 5 of `validation/SCOREBOARD.md`: the detection table, the false alarms and the
// run without IODA and RIPEstat. Every figure is read from the report of this run; none is typed
// here. The words "power outage" and "blackout" appear only for the kind `electrical`
// (Requirement 26.21).
import type { RateFigure } from "./control-accounting.ts";
import type { DetectorReport, VariantReport } from "./detector-report.ts";

const num = (x: number | null, digits = 3): string => (x === null ? "n/a" : x.toFixed(digits));

export function rateText(r: RateFigure): string {
  if (r.status === "not run") return "not run (no zone-hours)";
  const bound = r.isUpperBound
    ? `no alarm seen: upper limit ${num(r.upperLimitPer1000)}`
    : `${num(r.estimatePer1000)}, upper limit ${num(r.upperLimitPer1000)}`;
  const flag = r.boundedNotVerified ? ", bounded but not verified" : "";
  return `${String(r.alarms)} alarms in ${String(r.zoneHours)} zone-hours: ${bound} per 1,000 zone-hours (95 % one-sided, exact Poisson)${flag}`;
}

const delay = (d: number | "not defined" | null): string =>
  d === null ? "none" : d === "not defined" ? "not defined" : `${String(d)} s`;

function eventRows(v: VariantReport): string[] {
  return v.events.map(
    (e) =>
      `| ${e.event} | ${e.onsetUsed} | ${e.watchDetected ? "yes" : "no"} | ${e.confirmedDetected ? "yes" : "no"} | ${delay(e.delaySecondsToWatch)} | ${delay(e.delaySecondsToConfirmed)} | ${e.kind} | ${typeof e.firstNonUndetermined === "string" ? e.firstNonUndetermined : `${e.firstNonUndetermined.kind} at ${e.firstNonUndetermined.atUtc}`} | ${e.blocksAtFirstConfirmed.join(", ") || "none"} | ${e.baselineKind} | ${e.hasGridWitness ? "yes" : "no"} | ${e.attributionCalibration} |`,
  );
}

const EVENT_HEAD = [
  "| Event | Onset used | Watch | Confirmed | Delay to watch | Delay to confirmed | Kind at first confirmed | First kind other than undetermined | Blocks | Baseline | Grid witness | Attribution |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
];

/** Section 3. */
export function renderDetection(d: DetectorReport): string[] {
  return [
    "## Detection, default settings",
    "",
    `Run time ${String(d.runtimeSeconds)} s. Errors: ${String(d.errors.length)}. Missing files: ${String(d.missingFiles.length)}${d.missingFiles.length > 0 ? ` (${d.missingFiles.join(", ")})` : ""}.`,
    "",
    ...EVENT_HEAD,
    ...eventRows(d.detector),
    "",
    "Delays run from the verified onset; Czechia has none and uses the assumed onset. A negative delay is kept: the first level came before the onset.",
    "",
    "### By baseline kind",
    "",
    "| Baseline kind | Events | Detected at watch | Detected at confirmed | Control zone-hours | Watch alarms | Confirmed alarms |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...d.byBaselineKind.map(
      (b) =>
        `| ${b.baselineKind} | ${String(b.events)} | ${String(b.eventsDetectedAtWatch)} | ${String(b.eventsDetectedAtConfirmed)} | ${String(b.controlZoneHours)} | ${String(b.watchAlarms)} | ${String(b.confirmedAlarms)} |`,
    ),
    "",
    `Events with a grid witness: ${String(d.gridWitnessEvents.length)} (${d.gridWitnessEvents.join(", ")}).`,
    "",
    `Magnitude: ${d.magnitude.present ? "present for some zones" : "absent for every zone"}${d.magnitude.reasons.length > 0 ? `, reason ${d.magnitude.reasons.join(", ")} (no population data is committed)` : ""}.`,
    "",
  ];
}

/** Section 5. */
export function renderWithoutIoda(d: DetectorReport): string[] {
  const v = d.withoutIodaRipestat;
  const fa = v.accounting.falseAlarms;
  return [
    "## Without IODA and RIPEstat",
    "",
    "The same detector with those two sources removed from the input, to show that the engine still answers without them.",
    "",
    ...EVENT_HEAD,
    ...eventRows(v),
    "",
    `- watch: ${rateText(fa.watch)}`,
    `- confirmed: ${rateText(fa.confirmed)}`,
    `- confirmed, zone-windows with two or more Blocks: ${rateText(fa.confirmedTwoOrMoreBlocks)}`,
    `- confirmed, kind electrical (false blackout alarms): ${rateText(fa.confirmedByKind.electrical)}`,
    "",
  ];
}
