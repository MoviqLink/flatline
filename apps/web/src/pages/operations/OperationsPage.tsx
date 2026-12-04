import { useEffect, type ReactElement } from "react";
import { zoneName } from "../../copy/zone-name.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { Link, useRouter } from "../../router/Router.js";
import { matchRoute } from "../../router/match-route.js";
import { CountryPicker } from "../devices/CountryPicker.js";
import { SectionIcon } from "../../ui/SectionIcon.js";
import { OperationsFrame } from "./OperationsFrame.js";
import { useMonitorCountries } from "./useMonitorCountries.js";
import "./operations.css";

const VIEWS = {
  mesh: { path: "/mapa/ES", title: "Territorial mesh" },
  satellite: { path: "/satelite", title: "Night observatory" },
  mesh3d: { path: "/interconexion-3d", title: "3D interconnection" },
  cards: { path: "/fichas", title: "Device cards" },
} as const;

type View = keyof typeof VIEWS;
type TerritorialView = "mesh" | "satellite";
type RouteView = View | "monitor";

const TABS: readonly TerritorialView[] = ["mesh", "satellite"];
const galleryParams = ["comparar", "fecha"] as const;

function copyGalleryParams(target: URLSearchParams, source: URLSearchParams) {
  for (const key of galleryParams) {
    const value = source.get(key);
    if (value !== null) target.set(key, value);
  }
}

function monitorHref(view: TerritorialView, country: string, search?: URLSearchParams): string {
  const params = new URLSearchParams({ pais: country });
  if (view === "satellite") params.set("vista", "satelite");
  if (search) copyGalleryParams(params, search);
  return "/monitor?" + params;
}

const PREFIX = "/operaciones";

function operationalPath(path: string): boolean {
  const name = matchRoute(path, null).page;
  return name === "monitor" || Object.hasOwn(VIEWS, name);
}

export function OperationsPage({
  view,
  zone,
}: {
  readonly view: RouteView;
  readonly zone?: string | undefined;
}): ReactElement {
  const { pathname, search, navigate } = useRouter();
  const { language, t } = useLanguage();
  const service = useMonitorCountries();
  const publicParams = new URLSearchParams(search);
  const query = new URLSearchParams(publicParams);
  const requested = (zone ?? query.get("pais") ?? query.get("country") ?? "ES").toUpperCase();
  useEffect(() => {
    if (service === false) navigate("/grid/" + requested, true);
  }, [service, requested, navigate]);
  const countries = service || [];
  const country = countries.includes(requested) ? requested : (countries[0] ?? "ES");
  const selected: View =
    view === "monitor" ? (query.get("vista") === "satelite" ? "satellite" : "mesh") : view;
  const isTerritorial = selected === "mesh" || selected === "satellite";
  const validPath = selected === "mesh" ? "/mapa/" + country : VIEWS[selected].path;
  const choices = countries
    .map((code) => ({ code, name: zoneName(code, language) }))
    .sort((a, b) => a.name.localeCompare(b.name, language));
  query.delete("modo");
  query.delete("vista");
  query.delete("country");
  query.set("lang", language);
  if (selected === "satellite") {
    query.set("pais", country);
    query.set("selector", "compartido");
  } else {
    query.delete("pais");
    for (const key of galleryParams) query.delete(key);
    if (selected === "mesh" && !["dispositivo", "nodo", "caidas"].some((key) => query.has(key)))
      query.set("vista", "calor");
  }
  const queryString = query.toString();
  const src = PREFIX + validPath + (queryString ? "?" + queryString : "") + window.location.hash;

  const syncPublicAddress = (current: Location) => {
    if (current.pathname !== PREFIX + validPath) return;
    const publicQuery = new URLSearchParams(current.search);
    publicQuery.delete("lang");
    publicQuery.delete("selector");
    publicQuery.delete("vista");
    if (view === "monitor") {
      publicQuery.set("pais", country);
      if (selected === "satellite") publicQuery.set("vista", "satelite");
      else copyGalleryParams(publicQuery, publicParams);
    }
    const next = pathname + (publicQuery.size ? "?" + publicQuery.toString() : "") + current.hash;
    if (next !== window.location.pathname + window.location.search + window.location.hash)
      navigate(next, true);
  };

  return (
    <div className="territorial-operations">
      <nav className="territorial-nav" aria-label={t("Territorial tools")}>
        <div className="territorial-tabs">
          {TABS.map((destination) => (
            <Link
              key={destination}
              href={monitorHref(destination, country, publicParams)}
              aria-current={destination === selected ? "page" : undefined}
            >
              <SectionIcon name={destination} />
              {t(VIEWS[destination].title)}
            </Link>
          ))}
        </div>
        {isTerritorial && choices.length > 0 && (
          <CountryPicker
            options={choices}
            selected={country}
            onSelect={(code) => navigate(monitorHref(selected, code))}
          />
        )}
      </nav>
      {service ? (
        <OperationsFrame
          key={validPath + "-" + country + "-" + language}
          src={src}
          title={t(VIEWS[selected].title)}
          scopeSelect={selected === "mesh"}
          openPublicRoute={(target) => {
            if (!operationalPath(target.pathname)) return false;
            navigate(target.pathname + target.search + target.hash);
            return true;
          }}
          syncPublicAddress={syncPublicAddress}
        />
      ) : (
        service === null && (
          <p className="territorial-status" role="status">
            {t("Loading territorial data…")}
          </p>
        )
      )}
    </div>
  );
}
