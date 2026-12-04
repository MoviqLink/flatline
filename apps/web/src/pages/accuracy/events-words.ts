import type { CatalogIndex, ScoreboardFile } from "@flatline/catalog-types";
import { translator, type Language } from "../../i18n/translate.js";
import { headlineNumber } from "./headline.js";

export const NOT_DETECTED = "Not detected";

/** "120 s after the onset", "246 min before the onset". Minutes from 600 s up, rounded. No sign. */
export function delayWords(seconds: number, language: Language = "en"): string {
  const t = translator(language);
  const abs = Math.abs(seconds);
  const amount =
    abs >= 600
      ? t("{count} min", { count: Math.round(abs / 60) })
      : t("{count} s", { count: Math.round(abs) });
  return t(seconds < 0 ? "{amount} before the onset" : "{amount} after the onset", { amount });
}

/** The name of an event in the catalogue index. The id when the index does not know it. */
export function eventName(
  index: CatalogIndex | null,
  id: string,
  language: Language = "en",
): string {
  const name = index?.events.find((e) => e.id === id)?.name;
  return name === undefined ? id : translator(language)(name);
}

const countOf = (file: ScoreboardFile, key: string): number | null => {
  const v: unknown = file.headline[key];
  if (typeof v !== "object" || v === null) return null;
  const alarms = (v as { alarms?: { value?: unknown } }).alarms?.value;
  return typeof alarms === "number" ? alarms : null;
};

/** One sentence that joins the false-alarm figures. Only figures of the headline. Null when one is missing. */
export function falseAlarmSentence(file: ScoreboardFile, language: Language = "en"): string | null {
  const t = translator(language);
  const watch = countOf(file, "falseAlarmsWatch");
  const confirmed = countOf(file, "falseAlarmsConfirmed");
  const hours = headlineNumber(file, "controlZoneHours");
  const blackouts = headlineNumber(file, "falseBlackoutAlarms");
  if (watch === null || confirmed === null || hours === null || blackouts === null) return null;
  const second =
    blackouts === 0
      ? t("None of them was called a power blackout.")
      : t(
          blackouts === 1
            ? "{count} of them was called a power blackout."
            : "{count} of them were called a power blackout.",
          { count: blackouts },
        );
  return t(
    "On ordinary days it raised {watch} watches and {confirmed} confirmed alarms in {hours} zone-hours. {summary}",
    {
      watch,
      confirmed,
      hours,
      summary: second,
    },
  );
}
