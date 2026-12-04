import type { Language } from "../i18n/translate.js";

const names = new Map<Language, Intl.DisplayNames>();

function displayNames(language: Language): Intl.DisplayNames {
  const existing = names.get(language);
  if (existing !== undefined) return existing;
  const formatter = new Intl.DisplayNames(language, { type: "region", fallback: "none" });
  names.set(language, formatter);
  return formatter;
}

/** ISO 3166-1 alpha-2 name, with the supplied name or code as fallback. */
export function zoneName(zone: string, language: Language = "en", fallback = zone): string {
  if (!/^[A-Z]{2}$/.test(zone) || (language === "en" && fallback !== zone)) return fallback;
  try {
    return displayNames(language).of(zone) || fallback;
  } catch {
    return fallback;
  }
}
