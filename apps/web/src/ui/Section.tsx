import type { ReactElement, ReactNode } from "react";
import { Words } from "../copy/word-rule.js";

/** Section header: a display title in --light, one line in --ink-soft, a hairline under both. */
export function Section(props: {
  readonly title: string;
  readonly lede?: string;
  readonly level?: 1 | 2;
  readonly children?: ReactNode;
}): ReactElement {
  const H = props.level === 1 ? "h1" : "h2";
  return (
    <section className="section">
      <header className="section-head">
        <H>
          <Words text={props.title} />
        </H>
        {props.lede !== undefined && (
          <p className="lede">
            <Words text={props.lede} />
          </p>
        )}
      </header>
      {props.children}
    </section>
  );
}
