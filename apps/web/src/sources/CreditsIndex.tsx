import type { ReactElement, ReactNode } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";

export const CREDIT_SECTIONS = {
  internet: {
    id: "internet-credits",
    title: "Internet connectivity",
    description:
      "These services measure whether networks can be reached and which routes they announce.",
  },
  devices: {
    id: "device-credits",
    title: "Device networks",
    description:
      "These networks report signals from internet probes, air sensors, radio receivers and weather stations.",
  },
  electricity: {
    id: "electricity-credits",
    title: "Power grid data",
    description:
      "Operators and public agencies publish demand, generation, supply and incident records.",
  },
  archive: {
    id: "archive-and-validation",
    title: "Archive and validation",
    description:
      "Consult the sources Flatline uses to reconstruct past incidents and evaluate its results.",
  },
  satellite: {
    id: "satellite-credits",
    title: "Satellite imagery",
    description: "The night observatory shows light measured by the VIIRS instrument on NOAA-20.",
  },
  maps: {
    id: "basemap-credits",
    title: "Maps and time zones",
    description:
      "These sources provide the maps, administrative boundaries and local times shown on Flatline.",
  },
  method: { id: "method-credits", title: "How it knows" },
} as const;

export function CreditsIndex(): ReactElement {
  const { t } = useLanguage();
  return (
    <nav className="credits-index" aria-labelledby="credits-index-title">
      <h2 id="credits-index-title">{t("On this page")}</h2>
      <ul>
        {Object.values(CREDIT_SECTIONS).map(({ id, title }) => (
          <li key={id}>
            <a href={"#" + id}>{t(title)}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function CreditSection({
  section,
  children,
}: {
  readonly section: { readonly id: string; readonly title: string; readonly description: string };
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useLanguage();
  return (
    <section className="credit-section" id={section.id} aria-labelledby={section.id + "-title"}>
      <header className="section-head">
        <h2 id={section.id + "-title"}>{t(section.title)}</h2>
        <p className="lede">{t(section.description)}</p>
      </header>
      {children}
    </section>
  );
}
