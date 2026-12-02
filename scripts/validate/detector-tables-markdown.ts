// Sections 6 to 9 and 11 to 12 of `validation/SCOREBOARD.md`: the ablation, the settings table, the
// heartbeat comparison, the disagreements, the Block map and the credit lines.
import { rateText } from "./detector-markdown.ts";
import type { ScoreboardBody } from "./scoreboard.ts";

type Lines = string[];

export function renderAblation(sb: ScoreboardBody): Lines {
  const d = sb.detector;
  if (d === undefined) return ["## Ablation", "", "Not run: the detector did not run.", ""];
  return [
    "## Ablation",
    "",
    "The committed settings with one piece replaced by its neutral version at a time. A piece whose removal changes no figure is marked no change.",
    "",
    "| Piece removed | Status | Figures that changed |",
    "| --- | --- | --- |",
    ...d.ablation.map(
      (r) =>
        `| ${r.pieceRemoved}: ${r.neutralVersion} | ${r.status} | ${r.changedFigures.map((k) => `${k} = ${String(r.figures[k])}`).join("; ") || "none"} |`,
    ),
    "",
  ];
}

export function renderSettingsTable(sb: ScoreboardBody): Lines {
  const d = sb.detector;
  if (d === undefined) return ["## Settings table", "", "Not run: the detector did not run.", ""];
  return [
    "## Settings table",
    "",
    d.settingsTable.delayNote,
    "",
    `Control zone-hours behind every row: ${String(d.settingsTable.zoneHours)}.`,
    "",
    "| minShare | minProbes | minOperators | Events detected | False alarms | Delay |",
    "| --- | --- | --- | --- | --- | --- |",
    ...d.settingsTable.rows.map(
      (r) =>
        `| ${String(r.minShare)} | ${String(r.minProbes)} | ${String(r.minOperators)} | ${String(r.eventsDetected)} of ${String(r.eventsTotal)} | ${rateText(r.falseAlarms)} | ${r.delay} |`,
    ),
    "",
  ];
}

export function renderHeartbeat(sb: ScoreboardBody): Lines {
  const d = sb.detector;
  if (d === undefined) return ["## Heartbeat comparison on Iberia", "", "Not run.", ""];
  return [
    "## Heartbeat comparison on Iberia",
    "",
    "| Witness | Zone | Reference silent share | Detector silent share at 30, 60, 90 min | Silence margin |",
    "| --- | --- | --- | --- | --- |",
    ...d.heartbeat.map(
      (h) =>
        `| ${h.witness} | ${h.zone} | ${String(h.reference?.silentShare ?? "n/a")} | ${h.detector.map((x) => `${String(x.silent)} of ${String(x.knownRhythmDevices)}`).join(", ")} | ${String(h.silenceMargin)} |`,
    ),
    "",
  ];
}

export function renderDisagreements(): Lines {
  return [
    "## Disagreements",
    "",
    "Not computed by this run: the validator does not collect the disagreements that the fusion reports, so no list is given and none is implied.",
    "",
  ];
}

export function renderBlockMap(sb: ScoreboardBody): Lines {
  const d = sb.detector;
  return [
    "## Block map and settings",
    "",
    `Settings hash: \`${sb.settingsHash}\` (the same as in the header).`,
    "",
    ...(d === undefined
      ? ["Block map: not run.", ""]
      : [
          "| Family | Block | Detects | Feeds attribution |",
          "| --- | --- | --- | --- |",
          ...Object.entries(d.blockMap).map(
            ([f, b]) =>
              `| ${f} | ${b.block} | ${b.detects ? "yes" : "no"} | ${b.feedsAttribution ? "yes" : "no"} |`,
          ),
          "",
        ]),
  ];
}

export function renderCredits(sb: ScoreboardBody): Lines {
  return ["## Credit lines", "", ...sb.creditLines.map((c) => `- ${c}`), ""];
}
