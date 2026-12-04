import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";
import type { PageKey } from "../copy/pages.js";
import { ageText } from "../live/live-words.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { LanguageSelect } from "../i18n/LanguageSelect.js";
import { utcLabel } from "../time/labels.js";
import { useLive } from "../live/LiveContext.js";
import { Link } from "../router/Router.js";
import { useSimulation } from "./simulation.js";
import { Menu } from "./Menu.js";
import "../styles/frame.css";

export const SOLID_AFTER_PX = 40;

/** 64 px, fixed. Transparent over the hero, solid after 40 px of scroll and on every other page. */
export function TopBar(props: {
  readonly page: PageKey;
  readonly overHero: boolean;
  readonly historical?: boolean;
  readonly hideReading?: boolean;
}): ReactElement {
  const { view, now } = useLive();
  const { language, t } = useLanguage();
  const simulation = useSimulation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const on = (): void => setScrolled(window.scrollY > SOLID_AFTER_PX);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);
  const solid = !props.overHero || scrolled;
  const age =
    props.hideReading || props.historical || view.generatedAt === null
      ? null
      : {
          text:
            language === "es"
              ? t("Latest reading: {time}", { time: utcLabel(view.generatedAt) })
              : `Updated ${ageText(now - view.generatedAt)}`,
          utc: new Date(view.generatedAt * 1000).toISOString(),
        };
  return (
    <>
      <header className="top-bar" data-solid={solid}>
        <div className="top-left">
          <button
            ref={button}
            type="button"
            className="menu-button"
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={t("Menu")}
            onClick={() => setOpen((o) => !o)}
          >
            <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true" focusable="false">
              <path d="M0 1h20M0 7h20M0 13h20" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
          <Link href="/" className="wordmark">
            FLATLINE
          </Link>
        </div>
        <div className="top-right">
          {!props.hideReading && (
            <div className="top-reading">
              <span
                className="status-pill"
                data-kind={props.historical ? "replay" : view.pill.kind}
              >
                {props.historical
                  ? t(simulation ? "Simulation" : "Historical replay")
                  : view.pill.text}
              </span>
              {age !== null && (
                <span className="top-age" title={age.utc}>
                  {age.text}
                </span>
              )}
            </div>
          )}
          <LanguageSelect />
        </div>
      </header>
      {open && <Menu current={props.page} onClose={close} />}
    </>
  );
}
