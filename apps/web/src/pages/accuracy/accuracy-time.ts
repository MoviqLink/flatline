import type { Translate } from "../../i18n/translate.js";

export function duration(seconds: number, t: Translate): string {
  const whole = Math.round(Math.abs(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  const minuteText = minutes ? t("{count} min", { count: minutes }) : "";
  const secondText = rest || !minutes ? t("{count} s", { count: rest }) : "";
  return [minuteText, secondText].filter(Boolean).join(" ");
}
