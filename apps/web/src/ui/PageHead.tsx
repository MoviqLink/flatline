import type { ReactElement } from "react";
import { PAGE_TEXT, type PageKey } from "../copy/pages.js";
import { Words } from "../copy/word-rule.js";

/** The display title (the page's one h1) and the one plain sentence that answers its question. */
export function PageHead(props: {
  readonly page: PageKey;
  readonly title?: string;
  readonly lede?: string;
  readonly extra?: string;
}): ReactElement {
  const text = PAGE_TEXT[props.page];
  return (
    <header className="section-head page-head">
      <h1>
        <Words text={props.title ?? text.title} />
      </h1>
      <p className="lede" data-opening>
        <Words text={props.lede ?? text.opening} />
      </p>
      {props.extra !== undefined && (
        <p className="lede">
          <Words text={props.extra} />
        </p>
      )}
    </header>
  );
}
