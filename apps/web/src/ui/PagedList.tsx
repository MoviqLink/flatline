import { useState, type Key, type ReactElement, type ReactNode } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { SHOW_LIMIT } from "./ShowAll.js";

/** Bounded list with stable row identities and a page number announced on navigation. */
export function PagedList<T>(props: {
  readonly items: readonly T[];
  readonly itemKey: (item: T) => Key;
  readonly render: (item: T) => ReactNode;
  readonly label: string;
  readonly className?: string;
}): ReactElement {
  const { t } = useLanguage();
  const label = t(props.label);
  const [selected, select] = useState(0);
  const pages = Math.ceil(props.items.length / SHOW_LIMIT);
  const current = Math.max(0, Math.min(selected, pages - 1));
  const start = current * SHOW_LIMIT;
  return (
    <div className="paged-list">
      {pages > 1 && (
        <nav className="pager" aria-label={t("{list} pages", { list: label })}>
          <button
            type="button"
            className="button"
            disabled={current === 0}
            onClick={() => select(current - 1)}
          >
            {t("Previous")}
          </button>
          <span className="small" aria-live="polite" aria-atomic="true">
            {t("Page {current} of {total}", { current: current + 1, total: pages })}
          </span>
          <button
            type="button"
            className="button"
            disabled={current + 1 === pages}
            onClick={() => select(current + 1)}
          >
            {t("Next")}
          </button>
        </nav>
      )}
      <ul className={props.className ?? "rows"} aria-label={label}>
        {props.items.slice(start, start + SHOW_LIMIT).map((item) => (
          <li key={props.itemKey(item)}>{props.render(item)}</li>
        ))}
      </ul>
    </div>
  );
}
