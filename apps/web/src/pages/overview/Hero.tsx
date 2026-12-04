import type { ReactElement } from "react";
import { PAGE_TEXT } from "../../copy/pages.js";
import { zoneName } from "../../copy/zone-name.js";
import { Words } from "../../copy/word-rule.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useLive } from "../../live/LiveContext.js";
import { Link } from "../../router/Router.js";
import "../../styles/hero.css";

const IMAGE_WIDTHS = "/hero/mesh-930.webp 930w, /hero/mesh-1862.webp 1862w";
const IMAGE_SIZES =
  "(min-width: 900px) max(100vw, 172vh), (min-width: 701px) max(100vw, 194vh), max(100vw, min(115vh, 860px))";

// These anchors follow the highlighted nodes in the illustration.
const COUNTRY_NODES = [
  { code: "US", left: "46.4%", top: "59.1%", compact: false },
  { code: "ES", left: "72%", top: "44.4%", compact: true },
  { code: "IT", left: "89.3%", top: "65.3%", compact: true },
  { code: "GB", left: "88.3%", top: "26.7%", compact: true },
  { code: "DE", left: "53.1%", top: "25%", compact: false },
  { code: "FR", left: "72.9%", top: "24.5%", compact: true },
] as const;

export function Hero(): ReactElement {
  const { view } = useLive();
  const { t, language } = useLanguage();
  return (
    <section className="hero" aria-label={t("Flatline node network")}>
      <div className="hero-text">
        {view.counters && (
          <p className="label" data-hero-label>
            {t("{count} countries monitored", { count: view.counters.watched })}
          </p>
        )}
        <h1 className="hero-sentence">{t("Early signals from the power grid")}</h1>
        <p className="hero-sub" data-opening>
          <Words text={PAGE_TEXT.overview.opening} />
        </p>
        <div className="button-row">
          <Link className="button" data-main="true" href="/incidencias">
            {t("View incidents")}
          </Link>
          <Link className="button" href="/history">
            <Words text="Replay a real blackout" />
          </Link>
        </div>
      </div>
      <div className="hero-network">
        <div className="hero-network-plane">
          <img
            className="hero-image"
            src="/hero/mesh-1862.webp"
            srcSet={IMAGE_WIDTHS}
            sizes={IMAGE_SIZES}
            width="1862"
            height="845"
            fetchPriority="high"
            alt=""
          />
          <nav aria-label={t("Country meshes")}>
            {COUNTRY_NODES.map(({ code, left, top, compact }) => {
              const name = zoneName(code, language);
              return (
                <Link
                  key={code}
                  className="hero-node"
                  data-compact={compact}
                  style={{ left, top }}
                  href={"/mapa/" + code}
                  aria-label={t("Open the mesh for {name}", { name })}
                >
                  <span className="hero-node-label" aria-hidden="true">
                    {name}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
      <div className="hero-fade" aria-hidden="true" />
    </section>
  );
}
