import { useEffect, useState, type ReactElement } from "react";
import { PAGE_TEXT } from "../../copy/pages.js";
import { Words } from "../../copy/word-rule.js";
import { useLive } from "../../live/LiveContext.js";
import { Link } from "../../router/Router.js";
import "../../styles/hero.css";

export const HERO_CREDIT =
  "Image: real positions of public devices on the night Earth. Not a live picture.";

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
        <source media="(max-width: 700px)" srcSet="/hero/earth-808.webp" />
        <img
          className="hero-image"
          data-settled={settled}
          src="/hero/earth-1920.webp"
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
