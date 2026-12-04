// A page cannot compute its own age without script, so it prints the time in UTC and says when it is stale.
import type { Fact, StateFile, StateLevel, StateZone } from "@flatline/catalog-types";
import { liteTranslator, type LiteLanguage, type LiteTranslate } from "./lite-copy.ts";
import { MAX_ITEM_TEXT, MAX_TEXT, esc, iso, items, layout } from "./lite-html.ts";

export const REFRESH_SECONDS = 300;
const STALE = "If this time is more than 45 minutes old, the reading is stale.";
const SPANISH_NAMES = new Intl.DisplayNames("es", { type: "region", fallback: "none" });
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
      return "Possible incident. Cause unconfirmed.";
    case "confirmed":
      if (z.kind?.value === "electrical") return "Power outage confirmed.";
      if (z.kind?.value === "internet_disruption") return "Internet disruption confirmed.";
      return "Disruption confirmed, cause undetermined.";
  }
}

const decimal = (n: number, language: LiteLanguage): string =>
  language === "es" ? n.toFixed(3).replace(".", ",") : n.toFixed(3);

const name = (code: string, zone: StateZone, language: LiteLanguage): string =>
  language === "es" && /^[A-Z]{2}$/.test(code) ? (SPANISH_NAMES.of(code) ?? zone.name) : zone.name;

function figure(f: Fact | null, language: LiteLanguage, t: LiteTranslate): string {
  return f === null
    ? t("none")
    : [decimal(f.value, language), t(f.unit), `(${t(f.certainty)}; ${f.sourceId.join(", ")})`].join(
        " ",
      );
}

function interval(z: StateZone, language: LiteLanguage, t: LiteTranslate): string {
  const i = z.darkShareInterval;
  if (i === null) return "";
  const lower = i.lower === null ? t("unbounded") : decimal(i.lower.value, language);
  return ` ${t("Interval")} ${lower} ${t("to")} ${decimal(i.upper.value, language)}.`;
}

/** One part for each family that counts the zone. */
function devicesLine(
  code: string,
  state: StateFile,
  language: LiteLanguage,
  t: LiteTranslate,
): string {
  const parts = Object.values(state.devices).flatMap((f) => {
    const c = f.byZone[code];
    if (c === undefined) return [];
    return [
      `${c.reported.value} ${t("of")} ${c.expected.value} ${t(f.label).toLocaleLowerCase(language)}`,
    ];
  });
  return parts.length === 0 ? "" : `${t("Devices reporting now")}: ${esc(parts.join("; "))}.<br>`;
}

function zonePage(
  code: string,
  z: StateZone,
  s: StateFile,
  refresh: boolean,
  language: LiteLanguage,
): string {
  const t = liteTranslator(language);
  const zoneName = name(code, z, language);
  const credits = Object.values(s.sources)
    .filter((x) => x.answered)
    .map((x) => x.creditLine);
  const since = z.since === null ? t("not applicable.") : esc(iso(z.since)) + " UTC.";
  const machineLine = language === "es" && z.line !== null ? ' lang="en"' : "";
  const body =
    `<p><a href="index.html">${t("All zones")}</a></p>` +
    `<h1>${esc(zoneName)} (${esc(code)})</h1>` +
    `<div class="${z.level}"><strong>${t(WORD[z.level])}.</strong> ${esc(t(verdict(z)))}` +
    (z.recovering ? " " + t("Recovery has started.") : "") +
    `</div>` +
    `<p>${devicesLine(code, s, language, t)}${t("Probability of an outage")}: ${esc(figure(z.probability, language, t))}.<br>` +
    `${t("Estimated dark share")}: ${esc(figure(z.darkShare, language, t))}.${esc(interval(z, language, t))}<br>` +
    `${t("Since")}: ${since}</p>` +
    `<h2>${t("Witnesses")}</h2><p>${t("Supporting blocks")}:</p>${items(z.supportingBlocks, MAX_ITEM_TEXT, t("None."))}` +
    `<p>${t("Missing witnesses")}:</p>${items(z.missingWitnesses, MAX_ITEM_TEXT, t("None."))}` +
    `<h2>${t("Reading")}</h2><p>${t("Time of the reading")}: ${esc(iso(z.bin))} UTC. ${t("Generated")} ${esc(s.reading.generatedAt)}.<br>${t(STALE)}</p>` +
    `<h2>${t("Line")}</h2><pre${machineLine}>${esc(z.line ?? t("no line"))}</pre><pre${machineLine}>${esc(z.lineShort ?? "")}</pre>` +
    `<h2>${t("Sources")}</h2>${items(credits, MAX_TEXT, t("None."))}`;
  return layout(
    `${zoneName}: ${t(WORD[z.level])}`,
    body,
    refresh ? REFRESH_SECONDS : null,
    language,
    `${code}.html`,
  );
}

const rank = (z: StateZone): number => (z.level === "confirmed" ? 2 : z.level === "watch" ? 1 : 0);

function indexPage(s: StateFile, refresh: boolean, language: LiteLanguage): string {
  const t = liteTranslator(language);
  const entries = Object.entries(s.zones);
  const row = ([code, z]: [string, StateZone]): string =>
    `<li class="${z.level}"><a href="${esc(code, 8)}.html">${esc(name(code, z, language), 40)} (${esc(code, 8)})</a>: ${t(WORD[z.level])}</li>`;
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
    `<h1>${t("Live reading")}</h1><p>${t("Text version for slow connections. Check the latest reading and its time by country.")}</p>` +
    `<p>${t("Time of the reading")}: ${esc(iso(s.reading.window.end - s.reading.window.binSeconds))} UTC.<br>${t(STALE)}</p>` +
    `<h2>${t("Above normal")}</h2>${above.length === 0 ? "<p>" + t("None.") + "</p>" : `<ul>${above.map(row).join("")}</ul>`}` +
    `<h2>${t("Other zones")}</h2><ul>${rest.map(row).join("")}</ul>`;
  return layout(
    t("Flatline · Text version"),
    body,
    refresh ? REFRESH_SECONDS : null,
    language,
    "index.html",
  );
}

/** File name (relative to a language's directory in lite/) to page text. */
export function litePages(
  s: StateFile,
  refresh: boolean,
  language: LiteLanguage = "en",
): Record<string, string> {
  const pages: Record<string, string> = { "index.html": indexPage(s, refresh, language) };
  for (const [code, z] of Object.entries(s.zones))
    pages[`${code}.html`] = zonePage(code, z, s, refresh, language);
  return pages;
}
