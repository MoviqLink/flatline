import type { ReactElement } from "react";
import { HomePage } from "./pages/HomePage.js";
import { NoReplayPage, NotFoundPage } from "./pages/NotFoundPage.js";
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
import { ScoreboardProvider } from "./data/ScoreboardContext.js";
import { loadCatalogIndex, loadScoreboard, type FetchLike } from "./data/loaders.js";
import { isCinema } from "./router/cinema.js";
import { Router, useRouter } from "./router/Router.js";
import type { Route } from "./router/match-route.js";
import { NavBar } from "./shell/NavBar.js";
import { SimulationBanner, SimulationProvider } from "./shell/simulation.js";
import "./theatre/cinema.css";

function renderPage(route: Route, fetchImpl: FetchLike): ReactElement {
  switch (route.page) {
    case "home":
      return <HomePage />;
    case "replay-list":
      return <ReplayCataloguePage />;
    case "theatre":
      return <TheatrePage eventId={route.eventId} fetchImpl={fetchImpl} />;
    case "scoreboard":
      return <ScoreboardPage />;
    case "sources":
      return <SourcesPage />;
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
      <SimulationBanner />
      <NavBar />
      <main className="page-main">{renderPage(route, props.fetchImpl)}</main>
    </div>
  );
}

/** Loads the catalogue index and the scoreboard once per session. A failure of either stays in state. */
export function App(props: { readonly fetchImpl?: FetchLike }): ReactElement {
  const fetchImpl = props.fetchImpl ?? defaultFetch;
  const catalog = useLoadOnce(loadCatalogIndex, fetchImpl);
  const scoreboard = useLoadOnce(loadScoreboard, fetchImpl);
  return (
    <SimulationProvider>
      <CatalogProvider state={catalog}>
        <ScoreboardProvider state={scoreboard}>
          <Router catalogIndex={catalogOrNull(catalog)}>
            <Shell fetchImpl={fetchImpl} />
          </Router>
        </ScoreboardProvider>
      </CatalogProvider>
    </SimulationProvider>
  );
}
