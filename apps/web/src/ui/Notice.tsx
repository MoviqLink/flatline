import type { ReactElement, ReactNode } from "react";

import { useLanguage } from "../i18n/LanguageContext.js";

/** An empty or failed state: one bordered sentence in the page's own layout. */
export function Notice(props: {
  readonly children: ReactNode;
  readonly tone?: "alert" | undefined;
}): ReactElement {
  const { t } = useLanguage();
  return (
    <p className="notice" role="status" data-tone={props.tone}>
      {typeof props.children === "string" ? t(props.children) : props.children}
    </p>
  );
}

/** Hairline skeleton rows. Never a spinner. */
export function Skeleton(props: { readonly rows?: number }): ReactElement {
  return (
    <div aria-hidden="true" data-skeleton>
      {Array.from({ length: props.rows ?? 3 }, (_, i) => (
        <div key={i} className="skeleton-row" />
      ))}
    </div>
  );
}
