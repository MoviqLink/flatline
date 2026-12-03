import type { ReactElement } from "react";
import { GLOSSARY, type GlossaryTerm } from "./glossary-text.js";

/** One entry per term, shown where the terms first appear on a page: the mark as it is drawn, the word, its meaning. */
export function Glossary(props: { readonly terms: readonly GlossaryTerm[] }): ReactElement {
  return (
    <dl className="glossary" aria-label="Terms used on this page">
      {props.terms.map((t) => {
        const text = GLOSSARY[t];
        const cut = text.indexOf(": ");
        return (
          <div key={t} data-term={t}>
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
