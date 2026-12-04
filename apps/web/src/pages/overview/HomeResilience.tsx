import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { UpsGuideLink } from "../devices/UpsGuideLink.js";
import "./home-resilience.css";

export function HomeResilience(): ReactElement {
  const { t } = useLanguage();
  return (
    <section className="home-section home-resilience" aria-labelledby="home-resilience-heading">
      <div>
        <h2 id="home-resilience-heading">{t("Designed to detect large-scale outages")}</h2>
        <p>
          {t(
            "Flatline tracks where signals disappear and return, from clusters in a city to outages across several countries. During a widespread event, it shows what is happening across the territories it monitors.",
          )}
        </p>
      </div>
      <div className="home-node-architecture">
        <h3>{t("Nodes designed for emergencies")}</h3>
        <p>
          {t(
            "A node with backup power can keep measuring when the mains fail. It sends readings as long as it has a link. If the link goes down, it saves the readings with their original timestamps and sends them when communication returns.",
          )}
        </p>
        <UpsGuideLink />
      </div>
    </section>
  );
}
