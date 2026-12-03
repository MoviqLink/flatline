import type { CatalogIndex, ScoreboardFile } from "@flatline/catalog-types";
import { headlineNumber } from "./headline.js";

export const NOT_DETECTED = "Not detected";

/** "120 s after the onset", "246 min before the onset". Minutes from 600 s up, rounded. No sign. */
export function delayWords(seconds: number): string {
  const abs = Math.abs(seconds);
  const amount =
    abs >= 600 ? `${String(Math.round(abs / 60))} min` : `${String(Math.round(abs))} s`;
  return `${amount} ${seconds < 0 ? "before" : "after"} the onset`;
}

/** The name of an event in the catalogue index. The id when the index does not know it. */
export function eventName(index: CatalogIndex | null, id: string): string {
  return index?.events.find((e) => e.id === id)?.name ?? id;
}

const countOf = (file: ScoreboardFile, key: string): number | null => {
  const v: unknown = file.headline[key];
  if (typeof v !== "object" || v === null) return null;
  const alarms = (v as { alarms?: { value?: unknown } }).alarms?.value;
  return typeof alarms === "number" ? alarms : null;
};

/** One sentence that joins the false-alarm figures. Only figures of the headline. Null when one is missing. */
export function falseAlarmSentence(file: ScoreboardFile): string | null {
  const watch = countOf(file, "falseAlarmsWatch");
  const confirmed = countOf(file, "falseAlarmsConfirmed");
  const hours = headlineNumber(file, "controlZoneHours");
  const blackouts = headlineNumber(file, "falseBlackoutAlarms");
  if (watch === null || confirmed === null || hours === null || blackouts === null) return null;
  const second =
    blackouts === 0
      ? "None of them was called a power blackout."
      : `${String(blackouts)} of them ${blackouts === 1 ? "was" : "were"} called a power blackout.`;
  return `On ordinary days it raised ${String(watch)} watches and ${String(confirmed)} confirmed alarms in ${String(hours)} zone-hours. ${second}`;
}
