import type { ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { GLOSSARY, type GlossaryTerm } from "./glossary-text.js";

/** One entry per term, shown where the terms first appear on a page: the mark as it is drawn, the word, its meaning. */
export function Glossary(props: { readonly terms: readonly GlossaryTerm[] }): ReactElement {
  const { t } = useLanguage();
  return (
    <dl className="glossary" aria-label={t("Terms used on this page")}>
      {props.terms.map((term) => {
        const text = t(GLOSSARY[term]);
        const cut = text.indexOf(": ");
        return (
          <div key={term} data-term={term}>
            <dt>
              <span className="glossary-mark" aria-hidden="true" />
              {text.slice(0, cut)}
            </dt>
            <dd>{text.slice(cut + 2)}</dd>
          </div>
        );
      })}
    </dl>
  );
}
