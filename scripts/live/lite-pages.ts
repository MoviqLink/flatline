// The light pages: one index and one page per zone, for a phone on a weak signal. A page cannot
// compute its own age without script, so it prints the time in UTC and says when it is stale.
import type { Fact, StateFile, StateLevel, StateZone } from "@flatline/catalog-types";
import { MAX_TEXT, esc, iso, items, layout } from "./lite-html.ts";

export const REFRESH_SECONDS = 300;
const STALE = "If this time is more than 45 minutes old, the reading is stale.";
const WORD: Readonly<Record<StateLevel, string>> = {
  none: "Normal",
  watch: "Watch",
  confirmed: "Confirmed",
  no_reading: "No reading",
};

function verdict(z: StateZone): string {
  switch (z.level) {
    case "no_reading":
      return "No reading: no witness answered for this zone. This is not a normal reading.";
    case "none":
      return "No outage signal in the last reading.";
    case "watch":
      return "Watch: one block of witnesses shows a signal. Not confirmed.";
    case "confirmed":
      if (z.kind?.value === "electrical") return "Power outage confirmed.";
      if (z.kind?.value === "internet_disruption") return "Internet disruption confirmed.";
      return "Disruption confirmed, cause undetermined.";
  }
}

const fig = (f: Fact | null): string =>
  f === null
    ? "none"
    : `${f.value.toFixed(3)} ${f.unit} (${f.certainty}; ${f.sourceId.join(", ")})`;

function interval(z: StateZone): string {
  const i = z.darkShareInterval;
  if (i === null) return "";
  return ` Interval ${i.lower === null ? "unbounded" : i.lower.value.toFixed(3)} to ${i.upper.value.toFixed(3)}.`;
}

function zonePage(code: string, z: StateZone, s: StateFile, refresh: boolean): string {
  const credits = Object.values(s.sources)
    .filter((x) => x.answered)
    .map((x) => x.creditLine);
  const body =
    `<p><a href="index.html">All zones</a></p>` +
    `<h1>${esc(z.name)} (${esc(code)})</h1>` +
    `<div class="${z.level}"><strong>${WORD[z.level]}.</strong> ${esc(verdict(z))}` +
    (z.recovering ? " Recovery has started." : "") +
    `</div>` +
    `<p>Probability of an outage: ${esc(fig(z.probability))}.<br>` +
    `Dark share: ${esc(fig(z.darkShare))}.${esc(interval(z))}<br>` +
    `Since: ${z.since === null ? "not applicable." : `${esc(iso(z.since))} UTC.`}</p>` +
    `<h2>Witnesses</h2><p>Supporting blocks:</p>${items(z.supportingBlocks)}` +
    `<p>Missing witnesses:</p>${items(z.missingWitnesses)}` +
    `<h2>Reading</h2><p>Time of the reading: ${esc(iso(z.bin))} UTC. Generated ${esc(s.reading.generatedAt)}.<br>${STALE}</p>` +
    `<h2>Line</h2><pre>${esc(z.line ?? "no line")}</pre><pre>${esc(z.lineShort ?? "")}</pre>` +
    `<h2>Sources</h2>${items(credits, MAX_TEXT)}`;
  return layout(`${z.name}: ${WORD[z.level]}`, body, refresh ? REFRESH_SECONDS : null);
}

const rank = (z: StateZone): number => (z.level === "confirmed" ? 2 : z.level === "watch" ? 1 : 0);

function indexPage(s: StateFile, refresh: boolean): string {
  const entries = Object.entries(s.zones);
  const row = ([code, z]: [string, StateZone]): string =>
    `<li class="${z.level}"><a href="${esc(code, 8)}.html">${esc(z.name, 40)} (${esc(code, 8)})</a>: ${WORD[z.level]}</li>`;
  const above = entries
    .filter(([, z]) => rank(z) > 0)
    .sort(
      ([a, x], [b, y]) =>
        rank(y) - rank(x) ||
        (y.probability?.value ?? 0) - (x.probability?.value ?? 0) ||
        (a < b ? -1 : 1),
    );
  const rest = entries.filter(([, z]) => rank(z) === 0).sort(([a], [b]) => (a < b ? -1 : 1));
  const body =
    `<h1>Live reading</h1><p>Time of the reading: ${esc(iso(s.reading.window.end - s.reading.window.binSeconds))} UTC.<br>${STALE}</p>` +
    `<h2>Above normal</h2>${above.length === 0 ? "<p>None.</p>" : `<ul>${above.map(row).join("")}</ul>`}` +
    `<h2>Other zones</h2><ul>${rest.map(row).join("")}</ul>`;
  return layout("Live reading", body, refresh ? REFRESH_SECONDS : null);
}

/** File name (relative to lite/) to page text. */
export function litePages(s: StateFile, refresh: boolean): Record<string, string> {
  const pages: Record<string, string> = { "index.html": indexPage(s, refresh) };
  for (const [code, z] of Object.entries(s.zones))
    pages[`${code}.html`] = zonePage(code, z, s, refresh);
  return pages;
}
