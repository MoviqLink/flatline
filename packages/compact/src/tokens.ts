/**
 * Every token, label and code the package can write. The encoder, the decoder
 * and the documentation read this one literal. Nothing restates a token.
 * The words "power outage" and "blackout" occur only in the electrical entries.
 */
export interface TokenEntry {
  readonly token: string;
  readonly label: string;
  readonly meaning: string;
}

const entry = (token: string, label: string, meaning: string): TokenEntry => ({
  token,
  label,
  meaning,
});

export const TOKENS = {
  format: entry("FL", "Format_Tag", "Answer_Line, followed by the format version. Live origin."),
  recorded: entry(".REC", "Replay_Mark", "Built from a recorded replay bundle."),
  simulation: entry(".SIM", "Replay_Mark", "Built from a simulation bundle."),
  provisional: entry(
    ".PRV",
    "Provisional mark",
    "Inside the one-hour late window. May still change.",
  ),
  levelNone: entry("NONE", "level", "No outage evidence."),
  levelWatch: entry("WATCH", "level", "One correlation block has crossed its threshold."),
  levelConfirmed: entry("CONFIRMED", "level", "Two or more independent blocks have crossed."),
  kindElectrical: entry(
    "KIND=ELECTRICAL",
    "kind",
    "Attributed to a power outage. The only kind that may be called a blackout.",
  ),
  kindInternet: entry("KIND=INTERNET", "kind", "Attributed to an internet-only disruption."),
  kindUndetermined: entry("KIND=UNDETERMINED", "kind", "The attribution test has not decided."),
  codeElectrical: entry("EL", "Kind_Code", "Kind electrical. A power outage, a blackout."),
  codeInternet: entry("NW", "Kind_Code", "Kind internet disruption."),
  codeUndetermined: entry("UD", "Kind_Code", "Kind undetermined."),
  probability: entry("P", "probability", "Probability of an outage, 0.00 to 1.00."),
  darkShare: entry("D", "dark share", "Fused dark share, 0.00 to 1.00."),
  noWitness: entry("NOWITNESS", "dark share", "No witness has data here. Replaces D and I."),
  interval: entry("I", "interval", "Dark share interval, lower bound then upper bound."),
  unbounded: entry("IU-", "interval", "Dark share interval with an unbounded lower bound."),
  blocks: entry("B", "blocks", "Count of independent blocks that support the result."),
  since: entry("SINCE=", "since", "UTC time at which the open episode began."),
  easing: entry("EASING", "Recovery_Token", "Open episode, dark share below half its peak."),
  unreachable: entry("UNREACHABLE", "gateway reply", "The data source cannot be reached."),
  wait: entry("WAIT", "gateway reply", "Rate limit. Followed by the seconds to wait and S."),
  age: entry("AGE=", "gateway reply", "Age in minutes of a cached answer, then M."),
  noCache: entry("NOCACHE", "gateway reply", "Unreachable and no cached answer."),
} as const;

export const TOKEN_LIST: readonly TokenEntry[] = Object.values(TOKENS);

/** Words a person can type. A zone code may come before SHORT and CREDITS. */
export const QUERY_WORDS: readonly TokenEntry[] = [
  entry("SHORT", "query word", "After a zone code: the short answer."),
  entry("CREDITS", "query word", "After a zone code: the credit lines of its sources."),
  entry("OPEN", "query word", "Zones with an open episode."),
  entry("HELP", "query word", "List the query words."),
];
