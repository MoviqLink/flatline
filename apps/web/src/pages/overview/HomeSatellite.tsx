import { useRef, useState, type ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { Link } from "../../router/Router.js";
import { paintNightImage } from "./night-color.mjs";

const PRODUCT_DATE = "2026-12-04";

export function HomeSatellite(): ReactElement {
  const { t, language } = useLanguage();
  const [enhanced, setEnhanced] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const date = new Intl.DateTimeFormat(language, { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(PRODUCT_DATE),
  );
  const imageLabel = t("Nighttime lights in the Iberian Peninsula");

  return (
    <section className="home-section home-satellite" aria-labelledby="home-satellite-heading">
      <h2 id="home-satellite-heading">{t("We use satellite observations")}</h2>
      <p>
        {t(
          "Night imagery adds a separate view of light on the ground. The observatory compares each country’s capture with earlier nights to reveal changes in brightness.",
        )}
      </p>
      <div className="home-satellite-pair">
        <figure>
          <div className="home-satellite-media">
            <img
              src="/hero/night-iberia.png"
              width="1280"
              height="1046"
              loading="lazy"
              alt={imageLabel}
              hidden={enhanced}
              onLoad={(event) => {
                if (canvas.current && paintNightImage(event.currentTarget, canvas.current)) {
                  setEnhanced(true);
                }
              }}
            />
            <canvas ref={canvas} hidden={!enhanced} role="img" aria-label={imageLabel} />
          </div>
          <figcaption>
            <strong>{imageLabel}</strong>
            <span>
              NASA GIBS · VIIRS/NOAA–20 · <time dateTime={PRODUCT_DATE}>{date}</time>
            </span>
          </figcaption>
        </figure>
        <figure>
          <div className="home-satellite-media">
            <img
              src="/hero/satellite-orbit.webp"
              width="1200"
              height="675"
              loading="lazy"
              alt={t("An Earth observation satellite above the night side of the planet")}
            />
          </div>
          <figcaption>
            <strong>{t("Earth observation from orbit")}</strong>
            <span>{t("Satellite illustration")}</span>
          </figcaption>
        </figure>
      </div>
      <Link className="home-link" href="/monitor?pais=ES&vista=satelite">
        {t("Open the night observatory")} <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}
