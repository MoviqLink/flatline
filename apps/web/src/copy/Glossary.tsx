import type { ReactElement } from "react";
import { GLOSSARY, type GlossaryTerm } from "./glossary-text.js";

/** One line per term, shown where the terms first appear on a page. */
export function Glossary(props: { readonly terms: readonly GlossaryTerm[] }): ReactElement {
  return (
    <ul className="rows small glossary" aria-label="Terms used on this page">
      {props.terms.map((t) => (
        <li key={t}>{GLOSSARY[t]}</li>
      ))}
    </ul>
  );
}
