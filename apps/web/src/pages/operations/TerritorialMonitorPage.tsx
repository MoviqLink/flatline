import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useLive } from "../../live/LiveContext.js";
import { Link, useRouter } from "../../router/Router.js";
import { PageHead } from "../../ui/PageHead.js";
import { SectionIcon } from "../../ui/SectionIcon.js";
import { CountryPicker } from "../devices/CountryPicker.js";
import { TerritoryMap } from "../devices/TerritoryMap.js";
import {
  NightComparison,
  observatoryCountry,
  observatoryOptions,
} from "../observatory/NightObservatoryPage.js";
import { useLiveBundle } from "../overview/useLiveBundle.js";
import "./operations.css";

const views = [
  { id: "mesh", label: "Territorial mesh" },
  { id: "satellite", label: "Night observatory" },
] as const;
type View = (typeof views)[number]["id"];

function monitorHref(zone: string, view: View): string {
  return "/monitor?pais=" + zone + (view === "satellite" ? "&vista=satelite" : "");
}

export function TerritorialMonitorPage(): ReactElement {
  const { t, language } = useLanguage();
  const { search, navigate } = useRouter();
  const { state } = useLive();
  const country = observatoryCountry(search);
  const view = new URLSearchParams(search).get("vista") === "satelite" ? "satellite" : "mesh";
  const evidence = useLiveBundle(view === "mesh", state?.reading.generatedAt);
  return (
    <div className="page territorial-operations">
      <PageHead page="monitor" />
      <nav className="territorial-nav" aria-label={t("Territorial tools")}>
        <div className="territorial-tabs">
          {views.map(({ id, label }) => (
            <Link
              key={id}
              href={monitorHref(country, id)}
              aria-current={view === id ? "page" : undefined}
            >
              <SectionIcon name={id} />
              {t(label)}
            </Link>
          ))}
        </div>
        <CountryPicker
          options={observatoryOptions(language)}
          selected={country}
          onSelect={(code) => navigate(monitorHref(code, view))}
        />
      </nav>
      {view === "mesh" ? (
        <TerritoryMap
          key={country}
          fixedZone={country}
          evidence={evidence}
          archiveOnly
          initialMesh
        />
      ) : (
        <NightComparison zone={country} />
      )}
    </div>
  );
}
