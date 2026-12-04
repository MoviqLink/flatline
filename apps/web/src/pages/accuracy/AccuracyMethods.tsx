import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";

const METHODS = [
  [
    "Kalman filter",
    "Measures unusual changes in series such as electricity demand against their typical variation.",
  ],
  ["CUSUM", "Accumulates evidence across readings to detect a sustained change in signals."],
  ["Hidden Markov model", "Updates the estimated chance of an incident as each reading arrives."],
  [
    "Wald sequential test (SPRT)",
    "Weighs grid and internet evidence to assess the possible cause of an incident.",
  ],
] as const;

export function AccuracyMethods(): ReactElement {
  const { t } = useLanguage();
  return (
    <section className="accuracy-methods" aria-labelledby="accuracy-methods">
      <h2 id="accuracy-methods">{t("Inside the detector")}</h2>
      <ul className="accuracy-method-grid">
        {METHODS.map(([name, text]) => (
          <li key={name}>
            <h3>{t(name)}</h3>
            <p>{t(text)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
