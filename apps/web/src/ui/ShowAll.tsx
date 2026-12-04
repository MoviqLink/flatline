import { useState, type ReactElement, type ReactNode } from "react";

import { useLanguage } from "../i18n/LanguageContext.js";

export const SHOW_LIMIT = 8;

/** Shows eight rows and "Show all N" when there are more. */
export function ShowAll<T>(props: {
  readonly items: readonly T[];
  readonly render: (item: T, index: number) => ReactNode;
  readonly label?: string;
  readonly className?: string;
}): ReactElement {
  const { t } = useLanguage();
  const [all, setAll] = useState(false);
  const shown = all ? props.items : props.items.slice(0, SHOW_LIMIT);
  return (
    <>
      <ul
        className={props.className ?? "rows"}
        aria-label={props.label === undefined ? undefined : t(props.label)}
      >
        {shown.map((item, i) => (
          <li key={i}>{props.render(item, i)}</li>
        ))}
      </ul>
      {props.items.length > SHOW_LIMIT && !all && (
        <button type="button" className="button" onClick={() => setAll(true)}>
          {t("Show all {count}", { count: props.items.length })}
        </button>
      )}
    </>
  );
}
