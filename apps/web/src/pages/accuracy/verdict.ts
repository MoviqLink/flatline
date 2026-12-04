import { localNumeral, translator, type Language } from "../../i18n/translate.js";

const SUMMARY =
  "Confirmed false alarms: {alarms} in {hours} zone-hours, estimate {estimate} per 1,000 zone-hours, 95 % upper limit {limit} per 1,000. Target: {target} per 1,000 (1 per {targetHours} zone-hours).";
const STATEMENTS: Readonly<Record<string, string>> = {
  meets: "The detector meets the target: the upper limit is at or below it.",
  "does not meet":
    "The detector does not meet the target: the estimate is above it, and no setting was changed after the measurement windows were run.",
  "bounded but not verified":
    "The target is bounded but not verified: the estimate is at or below it and the upper limit is above it.",
  "not run": "The target could not be checked: there were no control zone-hours.",
};

/** Recreate the translated statement from the underlying figures. Older files may carry only prose. */
export function verdictWords(
  data: Record<string, unknown> | undefined,
  language: Language,
): string | undefined {
  const statement = data?.["statement"];
  if (typeof statement !== "string" || language === "en" || data === undefined)
    return typeof statement === "string" ? statement : undefined;
  const t = translator(language);
  const verdict = data["verdict"];
  const values = {
    alarms: data["alarms"],
    hours: data["zoneHours"],
    estimate: data["estimatePer1000"],
    limit: data["upperLimitPer1000"],
    target: data["targetPer1000"],
    targetHours: data["zoneHoursPerAlarm"],
  };
  if (
    typeof verdict !== "string" ||
    STATEMENTS[verdict] === undefined ||
    Object.values(values).some((value) => typeof value !== "number" && value !== null)
  )
    return t(statement);
  const visible = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      typeof value !== "number"
        ? t("n/a")
        : key === "alarms" || key === "hours" || key === "targetHours"
          ? value
          : localNumeral(language, value.toFixed(3)),
    ]),
  );
  return `${t(SUMMARY, visible)} ${t(STATEMENTS[verdict])}`;
}
