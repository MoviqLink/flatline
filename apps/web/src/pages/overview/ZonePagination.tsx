import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import "./zone-pagination.css";

export function ZonePagination(props: {
  readonly page: number;
  readonly total: number;
  readonly onChange: (page: number) => void;
}): ReactElement {
  const { t } = useLanguage();
  const { page, total, onChange } = props;

  return (
    <nav className="zone-pagination" aria-label={t("Country pages")}>
      <button
        type="button"
        disabled={page === 1}
        aria-label={t("Previous page")}
        onClick={() => onChange(page - 1)}
      >
        ←
      </button>
      {Array.from({ length: total }, (_, index) => {
        const number = index + 1;
        return (
          <button
            type="button"
            key={number}
            aria-current={page === number ? "page" : undefined}
            aria-label={t("Country page {page}", { page: number })}
            onClick={() => onChange(number)}
          >
            {number}
          </button>
        );
      })}
      <button
        type="button"
        disabled={page === total}
        aria-label={t("Next page")}
        onClick={() => onChange(page + 1)}
      >
        →
      </button>
    </nav>
  );
}
