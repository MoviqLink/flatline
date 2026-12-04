/** Epoch seconds and ISO 8601 give the same instant (Requirement 1.8). */

import type { Translate } from "../i18n/translate.js";

export function toInstant(value: number | string): Date {
  return typeof value === "number" ? new Date(value * 1000) : new Date(value);
}

/** "2025-04-28 10:33 UTC", or "time unknown" for an unreadable value. */
export function formatUtc(value: number | string, t: Translate = (text) => text): string {
  const d = toInstant(value);
  if (Number.isNaN(d.getTime())) return t("time unknown");
  return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** Full ISO 8601 for a `dateTime` attribute, or undefined when unreadable. */
export function toIso(value: number | string): string | undefined {
  const d = toInstant(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
