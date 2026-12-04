import { useEffect, useRef, type KeyboardEvent, type ReactElement } from "react";
import { litePath, type PageKey } from "../copy/pages.js";
import { NAV } from "../copy/navigation.js";
import { Words } from "../copy/word-rule.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { Link } from "../router/Router.js";
import { SectionIcon } from "../ui/SectionIcon.js";
import "../styles/menu.css";

const FOCUSABLE = "a[href], button:not([disabled])";

const GROUPS = [
  [
    ["overview", "Home"],
    ["incidents", "Incidents"],
    ["grid", "Power grid"],
    ["devices", "Devices"],
  ],
  [
    ["monitor", "Territorial monitor"],
    ["satellite", "Night observatory"],
    ["history", "Past blackouts"],
    ["scoreboard", "Accuracy"],
  ],
  [
    ["radio", "Radio"],
    ["agents", "API and agents"],
    ["lite", "Text version"],
  ],
] as const;
type Destination = (typeof GROUPS)[number][number][0];

/** Lists the next actions in an emergency first. Escape, the backdrop and the close button dismiss it. */
export function Menu(props: {
  readonly current: PageKey;
  readonly onClose: () => void;
}): ReactElement {
  const { t, language } = useLanguage();
  const panel = useRef<HTMLDivElement>(null);
  const { onClose } = props;

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>("nav a")?.focus();
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const trap = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== "Tab") return;
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const first = items[0];
    const last = items[items.length - 1];
    if (first === undefined || last === undefined) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const taskLink = ([key, title]: readonly [Destination, string]): ReactElement => {
    const label = (
      <>
        <SectionIcon name={key} />
        <span>
          <Words text={title} />
        </span>
      </>
    );
    return (
      <li key={key}>
        {key === "lite" ? (
          <a className="menu-entry" href={litePath(language)} hrefLang={language} onClick={onClose}>
            {label}
          </a>
        ) : (
          <Link
            href={NAV.find((entry) => entry.key === key)!.path}
            className="menu-entry"
            aria-current={key === props.current ? "page" : undefined}
            onClick={onClose}
          >
            {label}
          </Link>
        )}
      </li>
    );
  };

  return (
    <>
      <div className="menu-backdrop" data-testid="menu-backdrop" onClick={onClose} />
      <div
        id="site-menu"
        ref={panel}
        className="menu-panel"
        role="dialog"
        aria-modal="true"
        aria-label={t("Menu")}
        onKeyDown={trap}
      >
        <div className="menu-head">
          <span className="wordmark">FLATLINE</span>
          <button
            type="button"
            className="menu-close"
            aria-label={t("Close menu")}
            onClick={onClose}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="m4 4 12 12M16 4 4 16" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        </div>
        <nav aria-label={t("Sections")}>
          {GROUPS.map((group) => (
            <ul key={group[0][0]}>{group.map(taskLink)}</ul>
          ))}
        </nav>
      </div>
    </>
  );
}
