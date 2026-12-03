// A reply line, field by field, in plain words. The values are read by the package's own decoder.
import { decodeLine } from "@flatline/compact";
import { zoneName } from "../../copy/zone-name.js";

export interface DecodedField {
  readonly token: string;
  readonly words: string;
}

const LEVELS: Readonly<Record<string, string>> = {
  NONE: "Level: normal. No evidence of an outage.",
  WATCH: "Level: watch. Something is wrong; not yet confirmed.",
  CONFIRMED: "Level: confirmed. Independent witnesses agree.",
};

const KINDS: Readonly<Record<string, string>> = {
  "KIND=ELECTRICAL": "Kind: electrical, a power failure.",
  EL: "Kind: electrical, a power failure.",
  "KIND=INTERNET": "Kind: internet disruption only.",
  NW: "Kind: internet disruption only.",
  "KIND=UNDETERMINED": "Kind: cause undetermined.",
  UD: "Kind: cause undetermined.",
};

const stamp = (t: string): string =>
  `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)} ${t.slice(9, 11)}:${t.slice(11, 13)} UTC`;

function describe(token: string, index: number): string {
  if (index === 0) {
    const origin = token.includes(".REC")
      ? "recorded replay"
      : token.includes(".SIM")
        ? "simulation, not a real event"
        : "live reading";
    return `Format 1, ${origin}${token.includes(".PRV") ? ", provisional: late data may still change it" : ""}.`;
  }
  if (index === 1) return `Zone: ${zoneName(token)} (${token}).`;
  if (index === 2) return `Time of the reading: ${stamp(token)}.`;
  if (LEVELS[token] !== undefined) return LEVELS[token] as string;
  if (KINDS[token] !== undefined) return KINDS[token] as string;
  if (token === "NOWITNESS") return "No witness has data here.";
  if (token === "EASING") return "Recovery has started: the dark share is below half its peak.";
  if (token.startsWith("SINCE=")) return `Since ${stamp(token.slice(6))}.`;
  if (/^P\d/.test(token)) return `Probability of an outage: ${token.slice(1)}.`;
  if (/^D\d/.test(token))
    return `Dark share: ${token.slice(1)}, the fraction of devices that went silent.`;
  if (token.startsWith("IU-"))
    return `Dark share interval: unbounded below, up to ${token.slice(3)}.`;
  if (/^I\d/.test(token)) return `Dark share interval: ${token.slice(1).replace("-", " to ")}.`;
  if (/^B\d/.test(token)) return `Independent blocks that support it: ${token.slice(1)}.`;
  return "Not part of an answer line.";
}

/** The fields of an answer line, or null when the line is a plain reply (help, open, an error). */
export function describeLine(line: string): readonly DecodedField[] | null {
  if (!decodeLine(line).ok) return null;
  return line.split(" ").map((token, i) => ({ token, words: describe(token, i) }));
}
