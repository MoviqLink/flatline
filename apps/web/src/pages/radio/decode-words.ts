// A reply line, field by field, in plain words. The values are read by the package's own decoder.
import { decodeLine } from "@flatline/compact";
import { localNumeral, translator, type Language } from "../../i18n/translate.js";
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

function describe(token: string, index: number, language: Language): string {
  const t = translator(language);
  const number = (raw: string): string => localNumeral(language, raw);
  if (index === 0) {
    const origin = t(
      token.includes(".REC")
        ? "recorded replay"
        : token.includes(".SIM")
          ? "simulation, not a real event"
          : "live reading",
    );
    const provisional = token.includes(".PRV")
      ? t(", provisional: late data may still change it")
      : "";
    return t("Format 1, {origin}{provisional}.", { origin, provisional });
  }
  if (index === 1) return t("Zone: {name} ({token}).", { name: zoneName(token, language), token });
  if (index === 2) return t("Time of the reading: {time}.", { time: stamp(token) });
  const label = LEVELS[token] ?? KINDS[token];
  if (label !== undefined) return t(label);
  if (token === "NOWITNESS") return t("No witness has data here.");
  if (token === "EASING") return t("Recovery has started: the dark share is below half its peak.");
  if (token.startsWith("SINCE=")) return t("Since {time}.", { time: stamp(token.slice(6)) });
  if (/^P\d/.test(token))
    return t("Probability of an outage: {value}.", { value: number(token.slice(1)) });
  if (/^D\d/.test(token))
    return t("Dark share: {value}, the estimated fraction of devices that are silent.", {
      value: number(token.slice(1)),
    });
  if (token.startsWith("IU-"))
    return t("Dark share interval: unbounded below, up to {value}.", {
      value: number(token.slice(3)),
    });
  if (/^I\d/.test(token)) {
    const [low = "", high = ""] = token.slice(1).split("-");
    return t("Dark share interval: {low} to {high}.", { low: number(low), high: number(high) });
  }
  if (/^B\d/.test(token))
    return t("Independent blocks that support it: {count}.", { count: number(token.slice(1)) });
  return t("Not part of an answer line.");
}

/** The fields of an answer line, or null when the line is a plain reply (help, open, an error). */
export function describeLine(
  line: string,
  language: Language = "en",
): readonly DecodedField[] | null {
  if (!decodeLine(line).ok) return null;
  return line.split(" ").map((token, i) => ({ token, words: describe(token, i, language) }));
}
