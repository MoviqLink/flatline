import type { FamilyId, ZoneResult } from "@flatline/engine";
import { translator, type Language } from "../i18n/translate.js";
import { NOT_DECIDED_YET } from "../copy/copy.js";

export type WitnessStatus =
  "unreachable" | "stale" | "no baseline" | "baseline too short" | "no spread" | "used";

type Witnesses = ZoneResult["witnesses"];

/** First match wins, in this order. A family in no list returns null. */
export function witnessStatus(family: FamilyId, witnesses: Witnesses): WitnessStatus | null {
  if (witnesses.unreachable.includes(family)) return "unreachable";
  if (witnesses.stale.includes(family)) return "stale";
  if (witnesses.noBaseline.includes(family)) return "no baseline";
  if (witnesses.baselineTooShort.includes(family)) return "baseline too short";
  if (witnesses.noSpread.includes(family)) return "no spread";
  if (witnesses.used.includes(family)) return "used";
  return null;
}

/** The sentence that goes with the word "unreachable". */
export const UNREACHABLE_SENTENCE = "the source could not be reached";

export interface KindWording {
  /** The engine's kindLabel exactly as given. Always rendered through KindLabel. */
  readonly text: string;
  readonly verbatim: true;
}

/** null at Level none or with no label. There is no second wording for any kind. */
export function kindWording(result: ZoneResult): KindWording | null {
  if (result.level === "none" || result.kind === null || result.kindLabel === null) return null;
  return { text: result.kindLabel, verbatim: true };
}

export const MAGNITUDE_NOT_AVAILABLE = "Magnitude not available";

/** The engine reason codes in words. */
const MAGNITUDE_REASON_WORDS: Readonly<Record<string, string>> = {
  population_missing: "no population figure for this zone",
  zero_dark_share: "no share of the zone is dark",
};

/**
 * Null when a magnitude exists. Otherwise "Magnitude not available", then ": "
 * and the engine's `magnitudeMissingReason` in words (a code is never shown; this replaces
 * "exactly as given" of Requirement 11.19). With no reason there is no separator.
 */
export function magnitudeWording(result: ZoneResult, language: Language = "en"): string | null {
  if (result.magnitude !== null) return null;
  const t = translator(language);
  const reason = result.magnitudeMissingReason;
  return reason === null
    ? t(MAGNITUDE_NOT_AVAILABLE)
    : `${t(MAGNITUDE_NOT_AVAILABLE)}: ${t(MAGNITUDE_REASON_WORDS[reason] ?? reason)}`;
}

export type AttributionView =
  | { readonly decided: false; readonly decision: typeof NOT_DECIDED_YET }
  | { readonly decided: true; readonly decidedAt: number };

/** Nothing at Level none. */
export function attributionView(result: ZoneResult): AttributionView | null {
  if (result.level === "none") return null;
  const at = result.attribution.decidedAt;
  return at === null
    ? { decided: false, decision: NOT_DECIDED_YET }
    : { decided: true, decidedAt: at };
}

export interface DisagreementItem {
  readonly families: readonly [FamilyId, FamilyId];
  readonly a: ZoneResult["disagreements"][number]["a"];
  readonly b: ZoneResult["disagreements"][number]["b"];
}

/** Both figures, side by side. No average is computed. */
export function disagreementView(result: ZoneResult): readonly DisagreementItem[] {
  return result.disagreements.map((d) => ({ families: d.families, a: d.a, b: d.b }));
}
