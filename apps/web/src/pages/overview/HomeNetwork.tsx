import { useState, type ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { HomeMeshCanvas } from "./HomeMeshCanvas.js";
import { brokenNodes, plotNodes, stillSilent } from "./home-mesh-data.js";
import "./home-network.css";

const recoveringNodes = brokenNodes.filter(
  (index) => !stillSilent.some((silent) => silent === index),
);

const STATES = [
  {
    phase: "observe",
    label: "Observe",
    title: "Many independent signals",
    body: "Flatline regularly reads public networks of internet probes, sensors and radio receivers. Their reports form a mesh of observation points across monitored countries.",
    silent: [],
    returning: [],
  },
  {
    phase: "detect",
    label: "Detect",
    title: "A sudden gap in the mesh",
    body: "When neighbouring devices go silent together, the pattern can reveal a possible cut or brief interruption early. Flatline checks independent signals and electrical readings where available.",
    silent: brokenNodes,
    returning: [],
  },
  {
    phase: "recover",
    label: "Follow recovery",
    title: "Signals start returning",
    body: "Devices report again at different times. Their return helps track which areas are reconnecting, from local groups to large disruptions spanning several zones.",
    silent: stillSilent,
    returning: recoveringNodes,
  },
] as const;

export function HomeNetwork(): ReactElement {
  const { t } = useLanguage();
  const [mode, setMode] = useState<(typeof STATES)[number]>(STATES[0]);
  return (
    <section className="home-section home-network" aria-labelledby="home-network-heading">
      <div className="home-network-copy">
        <h2 id="home-network-heading">{t("How the mesh works")}</h2>
        <div className="home-network-actions" role="group" aria-label={t("Explore the mesh")}>
          {STATES.map((state) => (
            <button
              type="button"
              className="button"
              aria-pressed={mode === state}
              aria-controls="home-network-example"
              key={state.label}
              onClick={() => setMode(state)}
            >
              {t(state.label)}
            </button>
          ))}
        </div>
        <div id="home-network-example" aria-live="polite">
          <h3>{t(mode.title)}</h3>
          <p>{t(mode.body)}</p>
          <p className="home-network-count">
            {t("{reporting} reporting · {silent} silent", {
              reporting: plotNodes.length - mode.silent.length,
              silent: mode.silent.length,
            })}
          </p>
        </div>
      </div>
      <figure className="home-mesh-example" data-phase={mode.phase}>
        <div className="home-mesh-title">
          <strong>{t("Iberian Peninsula")}</strong>
          <span>{t("Illustration of the observation mesh")}</span>
        </div>
        <HomeMeshCanvas silent={mode.silent} returning={mode.returning} />
        <figcaption className="home-mesh-caption">
          <ul aria-label={t("Map legend")}>
            <li data-signal="reporting">{t("Reporting")}</li>
            <li data-signal="silent">{t("Silent")}</li>
            {mode.returning.length > 0 && <li data-signal="restored">{t("Reconnected")}</li>}
          </ul>
          <span>Natural Earth</span>
        </figcaption>
      </figure>
    </section>
  );
}
