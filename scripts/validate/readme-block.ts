// The scoreboard block of README.md, written from `validation/scoreboard.json` and nothing else
// typed by hand (data-truth rule 2). Pure: `renderReadmeBlock` builds the text and `replaceBlock`
// puts it between the two markers. `run.ts` does the reading and the writing. No time is written, so
// two runs on an unchanged tree give the same README.
import type { Scoreboard } from "./scoreboard.ts";
import type { RateFigure, ScoreboardFact } from "./scoreboard-headline.ts";

export const START_MARKER = "<!-- scoreboard:start -->";
export const END_MARKER = "<!-- scoreboard:end -->";
export const README_FILE = "README.md";

const NOT_RUN = "not run";
const num = (x: number, digits = 0): string =>
  x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

const isFact = (x: unknown): x is ScoreboardFact =>
  typeof x === "object" && x !== null && "value" in x;
const isRate = (x: unknown): x is RateFigure => typeof x === "object" && x !== null && "rate" in x;

function ofEvents(f: ScoreboardFact | string, total: ScoreboardFact | string): string {
  return isFact(f) && isFact(total) ? `${num(f.value)} of ${num(total.value)}` : NOT_RUN;
}

function delay(f: ScoreboardFact | string): string {
  if (isFact(f)) return `${num(f.value)} s`;
  return f === "not defined" ? "not defined" : NOT_RUN;
}

function falseAlarms(r: RateFigure | string): string {
  if (!isRate(r)) return NOT_RUN;
  const rate = r.isUpperBound ? r.upperLimit95.value : r.rate.value;
  const head = `${num(r.alarms.value)} in ${num(r.zoneHours.value)} zone-hours: `;
  return `${head}${num(rate, 3)} per 1,000 (95 % upper limit ${num(r.upperLimit95.value, 3)})`;
}

/** Zero alarms print the 3 / N upper bound of the science rules, never a bare zero. */
function electrical(alarms: ScoreboardFact | string, hours: ScoreboardFact | string): string {
  if (!isFact(alarms) || !isFact(hours) || hours.value <= 0) return NOT_RUN;
  const per1000 = (n: number): string => num((n / hours.value) * 1000, 3);
  return alarms.value === 0
    ? `0 (95 % upper limit ${per1000(3)} per 1,000)`
    : `${num(alarms.value)} in ${num(hours.value)} zone-hours: ${per1000(alarms.value)} per 1,000`;
}

const VERDICT_WORD: Readonly<Record<string, string>> = {
  meets: "**met**",
  "does not meet": "**not met**",
  "bounded but not verified": "**bounded, not verified**",
};

function target(t: Scoreboard["headline"]["falseAlarmTarget"]): string {
  if (typeof t === "string") return NOT_RUN;
  return `${num(t.targetPer1000, 3)} per 1,000 zone-hours: ${VERDICT_WORD[t.verdict] ?? NOT_RUN}`;
}

function list(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;
}

/** The short name of an event: the catalogue name up to its first comma, or the id. */
export function shortEventNames(catalogue: unknown): Record<string, string> {
  const events = (catalogue as { events?: { id?: unknown; name?: unknown }[] } | null)?.events;
  const out: Record<string, string> = {};
  for (const e of Array.isArray(events) ? events : []) {
    if (typeof e.id === "string" && typeof e.name === "string") {
      out[e.id] = e.name.split(",")[0] ?? e.id;
    }
  }
  return out;
}

function table(rows: readonly (readonly [string, string, string])[]): string[] {
  const head: [string, string, string] = ["Figure", "Value", "Certainty"];
  const all = [head, ...rows];
  const width = [0, 1, 2].map((i) => Math.max(...all.map((r) => (r[i] ?? "").length)));
  const line = (r: readonly string[]): string =>
    `| ${r.map((c, i) => c.padEnd(width[i] ?? 0)).join(" | ")} |`;
  const rule = `| ${width.map((w) => "-".repeat(w)).join(" | ")} |`;
  return [line(head), rule, ...rows.map(line)];
}

/** The text from the start marker to the end marker, markers included. */
export function renderReadmeBlock(sb: Scoreboard, names: Readonly<Record<string, string>>): string {
  const h = sb.headline;
  const certainty = (f: ScoreboardFact | string): string => (isFact(f) ? f.certainty : "");
  const rows: [string, string, string][] = [
    [
      "Reference comparisons",
      `${num(sb.counts.pass)} pass, ${num(sb.counts.fail)} fail`,
      "reference",
    ],
    [
      "Events reaching watch",
      ofEvents(h.eventsDetectedAtWatch, h.eventsTotal),
      certainty(h.eventsDetectedAtWatch),
    ],
    [
      "Events reaching confirmed",
      ofEvents(h.eventsDetectedAtConfirmed, h.eventsTotal),
      certainty(h.eventsDetectedAtConfirmed),
    ],
    [
      "Median delay to watch, from the verified onset",
      delay(h.medianDelaySecondsToWatch),
      certainty(h.medianDelaySecondsToWatch),
    ],
    [
      "Median delay to confirmed, from the verified onset",
      delay(h.medianDelaySecondsToConfirmed),
      certainty(h.medianDelaySecondsToConfirmed),
    ],
    [
      "Confirmed false alarms in control weeks",
      falseAlarms(h.falseAlarmsConfirmed),
      isRate(h.falseAlarmsConfirmed) ? h.falseAlarmsConfirmed.rate.certainty : "",
    ],
    [
      "Confirmed false alarms of the electrical kind",
      electrical(h.falseBlackoutAlarms, h.controlZoneHours),
      certainty(h.falseBlackoutAlarms),
    ],
    ["Target for confirmed false alarms", target(h.falseAlarmTarget), ""],
  ];
  const events = sb.detector?.detector.events ?? [];
  const nameOf = (id: string): string => names[id] ?? id;
  const missed = events.filter((e) => !e.watchDetected).map((e) => nameOf(e.event));
  const watchOnly = events
    .filter((e) => e.watchDetected && !e.confirmedDetected)
    .map((e) => nameOf(e.event));
  const sentences = [`Not detected: ${missed.length > 0 ? list(missed) : "none"}.`];
  if (watchOnly.length > 0) sentences.push(`${list(watchOnly)} reached watch only.`);
  sentences.push("Full tables, ablation and controls: `validation/SCOREBOARD.md`.");
  return [
    START_MARKER,
    "",
    `Generated by \`npm run validate\` from \`validation/scoreboard.json\`, settings hash \`${sb.settingsHash}\`.`,
    "",
    ...table(rows),
    "",
    sentences.join(" "),
    END_MARKER,
  ].join("\n");
}

/** The README with the block between the markers replaced; null when the markers are not one pair. */
export function replaceBlock(readme: string, block: string): string | null {
  const count = (m: string): number => readme.split(m).length - 1;
  if (count(START_MARKER) !== 1 || count(END_MARKER) !== 1) return null;
  const start = readme.indexOf(START_MARKER);
  const end = readme.indexOf(END_MARKER);
  if (end < start) return null;
  return readme.slice(0, start) + block + readme.slice(end + END_MARKER.length);
}
