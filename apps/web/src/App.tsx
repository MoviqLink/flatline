import type { ReactElement } from "react";
import { OperationsPage } from "./pages/operations/OperationsPage.js";
import { TerritorialMonitorPage } from "./pages/operations/TerritorialMonitorPage.js";
import { NightObservatoryPage } from "./pages/observatory/NightObservatoryPage.js";
import { AgentsPage } from "./pages/agents/AgentsPage.js";
import { DevicesPage } from "./pages/devices/DevicesPage.js";
import { CountryPage } from "./pages/grid/CountryPage.js";
import { GridPage } from "./pages/grid/GridPage.js";
import { NoReplayPage, NotFoundPage } from "./pages/NotFoundPage.js";
import { ContactPage, PrivacyPage } from "./pages/SiteInformation.js";
import { HomePage } from "./pages/HomePage.js";
import { OverviewPage } from "./pages/overview/OverviewPage.js";
import { RadioPage } from "./pages/radio/RadioPage.js";
import { ReplayCataloguePage } from "./pages/ReplayCataloguePage.js";
import { ScoreboardPage } from "./pages/ScoreboardPage.js";
import { SourcesPage } from "./pages/SourcesPage.js";
import { TheatrePage } from "./pages/TheatrePage.js";
import {
  CatalogProvider,
  catalogOrNull,
  defaultFetch,
  useLoadOnce,
} from "./data/CatalogContext.js";
import { FetchProvider } from "./data/FetchContext.js";
import { ScoreboardProvider } from "./data/ScoreboardContext.js";
import { loadCatalogIndex, loadScoreboard, type FetchLike } from "./data/loaders.js";
import { LanguageProvider } from "./i18n/LanguageContext.js";
import { LiveProvider } from "./live/LiveContext.js";
import { isCinema } from "./router/cinema.js";
import { Router, useRouter } from "./router/Router.js";
import type { Route } from "./router/match-route.js";
import { Frame } from "./shell/Frame.js";
import { SimulationBanner, SimulationProvider } from "./shell/simulation.js";
import "./theatre/cinema.css";

function renderPage(route: Route, fetchImpl: FetchLike): ReactElement {
  switch (route.page) {
    case "home":
      return <HomePage />;
    case "incidents":
      return <OverviewPage />;
    case "grid":
      return route.zone ? <CountryPage zone={route.zone} /> : <GridPage />;
    case "devices":
      return <DevicesPage />;
    case "satellite":
      return <NightObservatoryPage />;
    case "monitor":
      return <TerritorialMonitorPage />;
    case "mesh":
    case "mesh3d":
    case "cards":
      return (
        <OperationsPage view={route.page} zone={route.page === "mesh" ? route.zone : undefined} />
      );
    case "replay-list":
      return <ReplayCataloguePage />;
    case "theatre":
      return <TheatrePage key={route.eventId} eventId={route.eventId} fetchImpl={fetchImpl} />;
    case "scoreboard":
      return <ScoreboardPage />;
    case "radio":
      return <RadioPage />;
    case "agents":
      return <AgentsPage />;
    case "sources":
      return <SourcesPage />;
    case "contact":
      return <ContactPage />;
    case "privacy":
      return <PrivacyPage />;
    case "no-such-replay":
      return <NoReplayPage />;
    case "not-found":
      return <NotFoundPage />;
  }
}

function Shell(props: { readonly fetchImpl: FetchLike }): ReactElement {
  const { route, search } = useRouter();
  return (
    <div className={isCinema(search) ? "page-root cinema" : "page-root"}>
      <Frame>
        <SimulationBanner />
        {renderPage(route, props.fetchImpl)}
      </Frame>
    </div>
  );
}

/** Loads the catalogue index and the scoreboard once per session, and the live reading every minute. */
export function App(props: { readonly fetchImpl?: FetchLike }): ReactElement {
  const fetchImpl = props.fetchImpl ?? defaultFetch;
  const catalog = useLoadOnce(loadCatalogIndex, fetchImpl);
  const scoreboard = useLoadOnce(loadScoreboard, fetchImpl);
  return (
    <LanguageProvider>
      <FetchProvider fetchImpl={fetchImpl}>
        <SimulationProvider>
          <CatalogProvider state={catalog}>
            <ScoreboardProvider state={scoreboard}>
              <LiveProvider fetchImpl={fetchImpl}>
                <Router catalogIndex={catalogOrNull(catalog)}>
                  <Shell fetchImpl={fetchImpl} />
                </Router>
              </LiveProvider>
            </ScoreboardProvider>
          </CatalogProvider>
        </SimulationProvider>
      </FetchProvider>
    </LanguageProvider>
  );
}
