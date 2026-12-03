import type { ReactElement } from "react";
import { NEXT_STEP, type PageKey } from "../copy/pages.js";
import { Words } from "../copy/word-rule.js";
import { Link } from "../router/Router.js";

/** The one button at the end of a page, to the next step of the line through the site. */
export function NextStep(props: { readonly page: PageKey }): ReactElement | null {
  const next = NEXT_STEP[props.page];
  if (next === undefined) return null;
  return (
    <p className="next-step">
      <Link href={next.to} className="button" data-main="true" data-next-step>
        Next: <Words text={next.label} />
      </Link>
    </p>
  );
}
