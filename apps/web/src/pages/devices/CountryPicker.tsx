import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import "./country-picker.css";

interface CountryOption {
  readonly code: string;
  readonly name: string;
  readonly detail?: string;
}

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function CountryPicker({
  options,
  selected,
  onSelect,
}: {
  readonly options: readonly CountryOption[];
  readonly selected: string;
  readonly onSelect: (code: string) => void;
}): ReactElement {
  const { t } = useLanguage();
  const id = useId();
  const host = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const current = options.find((option) => option.code === selected);
  const needle = fold(query.trim());
  const visible = options.filter(({ code, name }) => fold(code + " " + name).includes(needle));

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !host.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };

  return (
    <div
      className="country-picker"
      ref={host}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          close();
        }
      }}
    >
      <span className="country-picker-label" id={id + "-label"}>
        {t("Country")}
      </span>
      <button
        ref={trigger}
        type="button"
        className="country-picker-trigger"
        aria-labelledby={id + "-label " + id + "-value"}
        aria-expanded={open}
        aria-controls={open ? id + "-panel" : undefined}
        onClick={() => {
          setQuery("");
          setOpen(!open);
        }}
      >
        {current?.code && <span className="country-picker-code">{current.code}</span>}
        <span id={id + "-value"}>{current?.name ?? t("Choose a country")}</span>
        <span className="country-picker-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div className="country-picker-panel" id={id + "-panel"}>
          <label>
            <span>{t("Search countries")}</span>
            <input
              ref={search}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {visible.length > 0 ? (
            <ul>
              {visible.map(({ code, name, detail }) => (
                <li key={code}>
                  <button
                    type="button"
                    data-country-option={code}
                    aria-pressed={selected === code}
                    onClick={() => {
                      onSelect(code);
                      close();
                    }}
                  >
                    <span className="country-picker-code" aria-hidden="true">
                      {code || "—"}
                    </span>
                    <span>
                      {name}
                      {detail && <small>{detail}</small>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status">{t("No countries match.")}</p>
          )}
        </div>
      )}
    </div>
  );
}
