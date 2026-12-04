import { translator, type Language } from "../../i18n/translate.js";
import { humanize } from "../../scoreboard/words.js";

const GROUPS = [
  "Earlier week1",
  "Earlier weeks2and3",
  "Event window controls",
  "Measurement",
  "False alarms confirmed two or more blocks",
  "False alarms confirmed by kind electrical",
  "False alarms confirmed by kind internet disruption",
  "False alarms confirmed by kind undetermined",
  "False alarms confirmed",
  "False alarms watch",
  "False alarms in affected zones",
  "False alarms",
  "Figures",
] as const;

/** The report flattens nested fields. Localize the group and the terminal field separately. */
export function scoreField(key: string, language: Language): string {
  const name = humanize(key);
  if (language === "en") return name;
  const t = translator(language);
  const group = GROUPS.find((part) => name === part || name.startsWith(`${part} `));
  if (group === undefined || name === group) return t(name);
  const field = humanize(name.slice(group.length + 1));
  return t("{group}: {field}", { group: t(group), field: t(field) });
}

export function scoreString(value: string, language: Language): string {
  if (language === "en" || /^[a-f0-9]{7,64}$/i.test(value)) return value;
  const t = translator(language);
  if (/^the level gate disabled:.+so no innovation is gated$/.test(value))
    return t("Level gate disabled");
  const count = /^(\d+) entries$/.exec(value);
  if (count !== null) return t("{count} entries", { count: Number(count[1]) });
  if (/[A-Z]/.test(value) && /^(?:[a-z][A-Za-z0-9]*, )*[a-z][A-Za-z0-9]*$/.test(value))
    return value
      .split(", ")
      .map((field) => scoreField(field, language))
      .join(", ");
  return t(value);
}
