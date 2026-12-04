import type { ReactElement } from "react";
import type { Fact } from "@flatline/catalog-types";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { utcClock } from "../../ui/time.js";

export function ElectricityTime({ fact }: { readonly fact: Fact }): ReactElement {
  const { t } = useLanguage();
  return (
    <time dateTime={new Date(fact.observedAt * 1000).toISOString()}>
      {t("Latest reading: {time}", { time: utcClock(fact.observedAt) })}
    </time>
  );
}
