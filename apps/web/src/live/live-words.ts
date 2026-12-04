// Words of the live reading. Pure. The two restricted words appear only for an electrical kind.
import { translator, type Language, type Translate } from "../i18n/translate.js";
import { utcLabel } from "../time/labels.js";
import type { LiveView } from "./live-state.js";
import { zoneName } from "../copy/zone-name.js";
import type { StateFile, StateKindName, StateLevel } from "@flatline/catalog-types";

export interface ZoneRef {
  readonly name: string;
  readonly kind: StateKindName | null;
}

export const NO_LIVE_SENTENCE = "No live reading yet.";
export const STALE_SENTENCE = "The live reading is stale.";
export const NO_ZONE_SENTENCE = "No zone has a usable reading.";
export const QUIET_SENTENCE = "No blackout detected.";

/** "Spain", "Spain and Portugal", "Spain, Portugal and 2 more". At most two names. */
export function nameList(names: readonly string[], language: Language = "en"): string {
  if (names.length <= 2) return names.join(language === "es" ? " y " : " and ");
  return translator(language)("{first}, {second} and {count} more", {
    first: names[0] ?? "",
    second: names[1] ?? "",
    count: names.length - 2,
  });
}

/** "just now", "4 min ago", "2 h ago", "3 days ago". */
export function ageText(seconds: number, language: Language = "en"): string {
  const t = translator(language);
  const s = Math.max(0, seconds);
  if (s < 60) return t("just now");
  if (s < 3600) return t("{count} min ago", { count: Math.floor(s / 60) });
  if (s < 86400) return t("{count} h ago", { count: Math.floor(s / 3600) });
  const d = Math.floor(s / 86400);
  return t(d === 1 ? "{count} day ago" : "{count} days ago", { count: d });
}

export function readingLabel(at: number, ageSeconds: number, language: Language): string {
  return language === "en"
    ? `LIVE READING · UPDATED ${ageText(ageSeconds).toUpperCase()}`
    : translator(language)("Latest reading: {time}", { time: utcLabel(at) });
}

/** Confirmed wins over watch. "Power outage" only when every confirmed zone is electrical. */
export function sentenceFor(
  confirmed: readonly ZoneRef[],
  watch: readonly ZoneRef[],
  language: Language = "en",
): string {
  const t = translator(language);
  if (confirmed.length > 0) {
    const where = nameList(
      confirmed.map((z) => z.name),
      language,
    );
    if (confirmed.every((z) => z.kind === "electrical"))
      return t("Power outage confirmed in {where}.", { where });
    if (confirmed.every((z) => z.kind === "internet_disruption")) {
      return t("Internet disruption confirmed in {where}.", { where });
    }
    return t("Disruption confirmed in {where}, cause undetermined.", { where });
  }
  if (watch.length > 0)
    return t("Something is wrong in {where}. Not confirmed yet.", {
      where: nameList(
        watch.map((z) => z.name),
        language,
      ),
    });
  return t(QUIET_SENTENCE);
}

/** A fresh reading can still have partial or missing coverage. */
export function freshPill(
  by: Readonly<{ confirmed: number; watch: number; none: number }>,
  noReading: number,
  t: Translate,
): LiveView["pill"] {
  return by.confirmed > 0
    ? { kind: "confirmed" as const, text: t("{count} CONFIRMED", { count: by.confirmed }) }
    : by.watch > 0
      ? { kind: "watch" as const, text: t("{count} ON WATCH", { count: by.watch }) }
      : by.none > 0 && noReading > 0
        ? { kind: "partial" as const, text: t("Partial reading") }
        : by.none > 0
          ? { kind: "quiet" as const, text: t("Grid stable") }
          : { kind: "not_live" as const, text: t("NOT LIVE") };
}

export function freshHeroSentence(state: StateFile, language: Language, empty: boolean): string {
  if (empty) return translator(language)(NO_ZONE_SENTENCE);
  const ref = (level: StateLevel) =>
    Object.entries(state.zones)
      .filter(([, z]) => z.level === level)
      .sort(([, a], [, b]) => (b.probability?.value ?? 0) - (a.probability?.value ?? 0))
      .map(([code, z]) => ({
        name: zoneName(code, language, z.name),
        kind: z.kind?.value ?? null,
      }));
  return sentenceFor(ref("confirmed"), ref("watch"), language);
}
