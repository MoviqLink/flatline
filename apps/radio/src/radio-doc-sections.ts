/**
 * The generated sections of docs/RADIO.md. Every token, word and number is read from
 * `packages/compact` (TOKEN_LIST, QUERY_WORDS, LINE_SETTINGS) or from the gateway settings
 * (RADIO_SETTINGS). Nothing is typed twice. Every example line is produced by the encoder.
 */
import { LINE_SETTINGS, QUERY_WORDS, TOKEN_LIST } from "@flatline/compact";
import { exampleResult, lineOf, recoveringResult, replyTo } from "./doc-example.ts";
import { RADIO_SETTINGS } from "./settings.ts";
import { code, section, table, tok } from "./radio-doc-format.ts";

type Entry = { value: unknown; kind: string; meaning: string };

const show = (v: unknown): string =>
  Array.isArray(v)
    ? v.map((x) => code(String(x).replaceAll("|", "\\|"))).join(" ")
    : code(String(v));

function settingTable(entries: readonly [string, Entry][]): string[] {
  const head = ["Setting", "Value", "Kind", "Meaning"];
  return table(
    head,
    entries.map(([k, s]) => [code(k), show(s.value), s.kind, s.meaning]),
  );
}

export function limitsSection(): string[] {
  return section("limits", "LINE_SETTINGS in packages/compact/src/settings.ts", [
    "Each limit is a setting of the compact package. The kind says where the number comes from.",
    "",
    ...settingTable(Object.entries(LINE_SETTINGS)),
  ]);
}

export function rateSection(): string[] {
  return section("rate limits", "RADIO_SETTINGS in apps/radio/src/settings.ts", [
    "Each limit is a setting of the gateway. None of them was checked against a duty-cycle rule.",
    "",
    ...settingTable(Object.entries(RADIO_SETTINGS)),
  ]);
}

export function tokenSection(): string[] {
  const rows = TOKEN_LIST.map((t) => [code(t.token), t.label, t.meaning]);
  return section("tokens", "TOKEN_LIST in packages/compact/src/tokens.ts", [
    ...table(["Token", "Label", "Meaning"], rows),
  ]);
}

export function queryWordSection(): string[] {
  const query = (q: string): string[] => [`Query: ${code(q)}`, "", "```", replyTo(q), "```", ""];
  const rows = QUERY_WORDS.map((w) => [code(w.token), w.label, w.meaning]);
  const body = [
    ...table(["Word", "Label", "Meaning"], rows),
    "",
    "Replies below come from the answerer, run on an invented zone. The credit line is a",
    "placeholder: the gateway sends the real credit lines as the source list writes them.",
    "",
    ...["ES", "ES SHORT", "ES CREDITS", "OPEN", "HELP", "ZZZ"].flatMap(query),
  ];
  return section(
    "query words",
    "QUERY_WORDS in packages/compact and answerQuery",
    body.slice(0, -1),
  );
}

const FL = (): string => `${tok("FL")}${LINE_SETTINGS.formatVersion.value}`;
const marks = (): string => `${FL()}[${tok(".REC")} or ${tok(".SIM")}][${tok(".PRV")}]`;
const kinds = (): string =>
  ["KIND=ELECTRICAL", "KIND=INTERNET", "KIND=UNDETERMINED"].map(tok).join(" or ");
const level = (): string => ["NONE", "WATCH", "CONFIRMED"].map(tok).join(" or ");
const codes = (): string => ["EL", "NW", "UD"].map(tok).join(" or ");
const interval = (): string => `${tok("I")}<lower>-<upper> or ${tok("IU-")}<upper>`;
const time = (): string => `${code("YYYYMMDDTHHMMZ")} time of the bin, UTC`;
const prob = (): string => code(`${tok("P")}<0.00-1.00>`);
const dark = (): string => `${code(`${tok("D")}<0.00-1.00>`)} or ${code(tok("NOWITNESS"))}`;

function examples(size: "long" | "short"): string[] {
  const live = lineOf(exampleResult(), size, "live");
  const rec = lineOf(recoveringResult(), size, "recorded");
  const block = (line: string): string[] => ["```", line, "```", ""];
  return [
    "Live, confirmed, open:",
    "",
    ...block(live),
    "Recorded, recovering, two hours later:",
    "",
    ...block(rec).slice(0, -1),
  ];
}

export function longSection(): string[] {
  const rows = [
    ["1", code(marks()), "always"],
    ["2", "zone", "always"],
    ["3", time(), "always"],
    ["4", code(level()), "always"],
    ["5", code(kinds()), "the kind is known"],
    ["6", prob(), "always"],
    ["7", dark(), "always"],
    ["8", code(interval()), "with a dark share"],
    ["9", code(`${tok("B")}<n>`), "always"],
    ["10", code(`${tok("SINCE=")}<time>`), "an episode is open"],
    ["11", code(tok("EASING")), "an episode is open and recovering"],
  ];
  return section("long line", "encodeLine, size long, on an invented result", [
    ...table(["#", "Field", "Written when"], rows),
    "",
    ...examples("long"),
  ]);
}

export function shortSection(): string[] {
  const rows = [
    ["1", code(marks()), "always"],
    ["2", "zone", "always"],
    ["3", time(), "always"],
    ["4", code(level()), "always"],
    ["5", `${code(codes())} Kind_Code`, "the level is confirmed and the kind is known"],
    ["6", prob(), "always"],
    ["7", dark(), "always"],
    ["8", code(interval()), "with a dark share"],
    ["9", code(tok("EASING")), "an episode is open and recovering. Always last"],
  ];
  const excluded = LINE_SETTINGS.shortExcludedCharacters.value.map(code).join(" ");
  return section("short line", "encodeLine, size short, on an invented result", [
    ...table(["#", "Field", "Written when"], rows),
    "",
    `The short line has no ${code(tok("B"))} and no ${code(tok("SINCE="))}.`,
    `It never holds these characters: ${excluded}.`,
    "",
    ...examples("short"),
  ]);
}

export function dropSection(): string[] {
  const list = (ts: string[]): string => ts.map((t) => code(tok(t))).join(", then ");
  const nw = code(tok("NOWITNESS"));
  return section("drop order", "the grammar of the encoder", [
    `Long line, when it exceeds its limit: ${list(["EASING", "SINCE=", "B", "I"])}, then the dark`,
    `share or ${nw}.`,
    `Short line, when it exceeds its limit: ${list(["I", "EASING", "D"])}.`,
    "",
    "Each field is dropped only as far as needed. The format tag, zone, time, level, probability",
    `and ${nw} are never dropped. In the short line the Kind_Code is never dropped.`,
    "If the required fields alone do not fit, the encoder gives no line.",
  ]);
}
