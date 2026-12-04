import type { ReactElement } from "react";
import { litePath } from "../copy/pages.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { useLive } from "../live/LiveContext.js";
import { Link } from "../router/Router.js";
import { Counter } from "../ui/Counter.js";
import { tallyProps, type Tally } from "./devices/device-tally.js";
import { Hero } from "./overview/Hero.js";
import { HomeResilience } from "./overview/HomeResilience.js";
import { HomeNetwork } from "./overview/HomeNetwork.js";
import { HomeSatellite } from "./overview/HomeSatellite.js";
import "./overview/home.css";

export function HomePage(): ReactElement {
  const { t, language } = useLanguage();
  const { state, view } = useLive();
  const counts = Object.values(state?.devices ?? {}).flatMap(({ label, worldwide }) =>
    worldwide
      ? [
          {
            label,
            listed: worldwide.expected.value,
            reporting: worldwide.reported.value,
            certainty: worldwide.reported.certainty,
          },
        ]
      : [],
  );
  const total = counts.reduce<Tally>(
    (sum, count) => ({
      listed: sum.listed + count.listed,
      reporting: sum.reporting + count.reporting,
    }),
    { listed: 0, reporting: 0 },
  );

  return (
    <>
      <Hero />
      <div className="page home-content">
        <HomeResilience />
        <HomeNetwork />
        <section className="home-section" aria-labelledby="home-device-heading">
          <h2 id="home-device-heading">{t("The devices behind the network")}</h2>
          {counts.length > 0 ? (
            <>
              {view.freshness === "stale" && (
                <p className="small">{t("Counts from the last available reading.")}</p>
              )}
              <div className="counters home-counters">
                <Counter
                  label="All devices"
                  {...tallyProps(total, language)}
                  certainty="measured"
                />
                {counts.map((count) => (
                  <Counter
                    key={count.label}
                    label={count.label}
                    {...tallyProps(count, language)}
                    certainty={count.certainty}
                  />
                ))}
              </div>
            </>
          ) : (
            <p>{t("The latest device counts are unavailable.")}</p>
          )}
          <Link className="home-link" href="/devices">
            {t("Explore connected devices")} <span aria-hidden="true">→</span>
          </Link>
        </section>
        <HomeSatellite />
        <section className="home-section home-emergency" aria-labelledby="home-emergency-heading">
          <div>
            <h2 id="home-emergency-heading">{t("Built for a power emergency")}</h2>
            <p>
              {t(
                "Residents and emergency teams can check which areas are losing contact and where devices are beginning to report again. Flatline offers a light text view for weak connections and a compact reading for radio and mesh networks.",
              )}
            </p>
          </div>
          <div className="button-row">
            <a className="button" href={litePath(language)}>
              {t("Text version")}
            </a>
            <Link className="button" href="/radio">
              {t("Radio and mesh")}
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
