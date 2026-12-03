import { useEffect, useState, type ReactElement } from "react";
import { PAGE_TEXT } from "../../copy/pages.js";
import { Words } from "../../copy/word-rule.js";
import { useLive } from "../../live/LiveContext.js";
import { Link } from "../../router/Router.js";
import "../../styles/hero.css";

export const HERO_CREDIT = "Real positions of public devices on the night Earth.";

// The picture covers the hero: wider than the window when the window is tall. `sizes` says so,
// and the browser takes the smallest file that is sharp on its screen.
const WIDE =
  "/hero/earth-1920.webp 1920w, /hero/earth-3840.webp 3840w, /hero/earth-5760.webp 5760w";
const WIDE_SIZES = "(max-aspect-ratio: 186/100) 186vh, 100vw";
const SQUARE =
  "/hero/earth-808.webp 808w, /hero/earth-1616.webp 1616w, /hero/earth-2424.webp 2424w";
const SQUARE_SIZES = "(max-aspect-ratio: 88/100) 88vh, 100vw";

/** The hero: the Earth at night, the live sentence, two buttons. The image settles once. */
export function Hero(): ReactElement {
  const { view } = useLive();
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSettled(true), 0);
    return () => clearTimeout(id);
  }, []);
  return (
    <section className="hero" aria-label="Live state">
      <picture className="hero-picture">
        <source media="(max-width: 700px)" srcSet={SQUARE} sizes={SQUARE_SIZES} />
        <img
          className="hero-image"
          data-settled={settled}
          src="/hero/earth-1920.webp"
          srcSet={WIDE}
          sizes={WIDE_SIZES}
          width="1920"
          height="808"
          alt=""
        />
      </picture>
      <div className="hero-fade" />
      <div className="hero-text">
        <p className="label" data-hero-label>
          {view.heroLabel}
        </p>
        <h1 className="hero-sentence" data-level={view.pill.kind}>
          <Words text={view.heroSentence} />
        </h1>
        <p className="hero-sub" data-opening>
          <Words text={PAGE_TEXT.overview.opening} />
        </p>
        <div className="button-row">
          <a className="button" data-main="true" href="#zones">
            See the zones
          </a>
          <Link className="button" href="/history">
            <Words text="Replay a real blackout" />
          </Link>
        </div>
      </div>
      <p className="hero-credit">{HERO_CREDIT}</p>
    </section>
  );
}
