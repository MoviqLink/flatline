import { useEffect, useRef, type KeyboardEvent, type ReactElement } from "react";
import { LITE_LABEL, LITE_PATH, NAV } from "../copy/pages.js";
import { Words } from "../copy/word-rule.js";
import { Link } from "../router/Router.js";
import type { PageKey } from "../copy/pages.js";
import "../styles/menu.css";

const FOCUSABLE = "a[href], button:not([disabled])";

/** The panel from the left. Escape and a click outside close it. Focus stays inside while open. */
export function Menu(props: {
  readonly current: PageKey;
  readonly onClose: () => void;
}): ReactElement {
  const panel = useRef<HTMLElement>(null);
  const { onClose } = props;
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const trap = (e: KeyboardEvent<HTMLElement>): void => {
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
  return (
    <>
      <div className="menu-backdrop" data-testid="menu-backdrop" onClick={onClose} />
      <nav id="site-menu" ref={panel} className="menu-panel" aria-label="Sections" onKeyDown={trap}>
        <ul>
          {NAV.map((e) => (
            <li key={e.key}>
              <Link
                href={e.path}
                className="menu-entry"
                aria-current={e.key === props.current ? "page" : undefined}
                onClick={onClose}
              >
                <span className="display">
                  <Words text={e.title} />
                </span>
                <span className="soft">
                  <Words text={e.line} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <a href={LITE_PATH} className="button" onClick={onClose}>
          {LITE_LABEL}
        </a>
      </nav>
    </>
  );
}
