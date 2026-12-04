// What the sheet of one zone says about Flatline's own network there, in plain words, from the
// state file alone: the answer, one line per kind of device, and how well the zone is covered.
import type { StateFile, StateLevel } from "@flatline/catalog-types";
import { formatCount } from "../../figure/format.js";
import { localNumeral, translator, type Language } from "../../i18n/translate.js";

export const VERDICT: Readonly<Record<StateLevel, string>> = {
  none: "No sign of an outage in the last reading.",
  watch: "Something is wrong here. It is not confirmed yet.",
  confirmed: "Confirmed: independent witnesses agree.",
  no_reading: "Insufficient evidence for an assessment.",
};

const PROBES = "ripe-atlas-probes";
const MEDIUM_FROM = 30;
const STRONG_FROM = 100;

type Coverage = "strong" | "medium" | "thin";
const TITLE: Readonly<Record<Coverage, string>> = {
  strong: "Strong coverage",
  medium: "Medium coverage",
  thin: "Thin coverage",
};
export const coverageRule = (language: Language): string =>
  translator(language)(
    "Coverage counts the internet probes of the zone: thin under {medium}, strong from {strong}. A confirmation needs two independent kinds of witness to agree.",
    { medium: MEDIUM_FROM, strong: STRONG_FROM },
  );

/** How well the zone is covered, by the internet probes the detector can weigh there. */
export function coverageOf(state: StateFile, zone: string, language: Language = "en") {
  const t = translator(language);
  const local = state.devices[PROBES]?.byZone[zone];
  if (!local)
    return { title: t("Coverage unknown"), sentence: t("No local probe count is available.") };
  const n = local.expected.value;
  const level: Coverage = n >= STRONG_FROM ? "strong" : n >= MEDIUM_FROM ? "medium" : "thin";
  return {
    title: t(TITLE[level]),
    sentence: t("Listed internet probes: {count}.", {
      count: localNumeral(language, formatCount(n)),
    }),
  };
}
