import type { ReactElement } from "react";
import { originWords } from "../../copy/readings.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { localNumeral } from "../../i18n/translate.js";
import { utcStamp } from "../../ui/time.js";
import type { DetailFact } from "./grid-details.js";

const units = {
  megawatts: "MW",
  "megawatt-hours": "MWh",
  "grams CO₂ per kilowatt-hour": "g CO₂/kWh",
  hertz: "Hz",
  seconds: "s",
} as const;

export function PowerValue({ fact }: { readonly fact: DetailFact }): ReactElement {
  const { language } = useLanguage();
  const value = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: fact.unit === "hertz" ? 3 : 1,
  }).format(fact.value);
  return (
    <span className="grid-detail-value mono">
      {localNumeral(language, value)} {units[fact.unit]}
    </span>
  );
}

function ReadingTime({ at }: { readonly at: number }): ReactElement {
  return <time dateTime={new Date(at * 1000).toISOString()}>{utcStamp(at)}</time>;
}

export function ReadingInfo({
  fact,
  capacity = false,
}: {
  readonly fact: Pick<DetailFact, "observedAt" | "certainty">;
  readonly capacity?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <p className="grid-reading-info small">
      <span>{t(originWords(fact.certainty))}</span>
      {capacity ? (
        <span>
          {t("Reference year {year}", {
            year: String(new Date(fact.observedAt * 1000).getUTCFullYear()),
          })}
        </span>
      ) : (
        <ReadingTime at={fact.observedAt} />
      )}
    </p>
  );
}
