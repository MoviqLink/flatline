// TEST SUPPORT. Mounts the whole App on a fake fetch that serves the Test_Bundle files. Never shipped.
import { render } from "@testing-library/react";
import { App } from "../App.js";
import type { FetchLike } from "../data/loaders.js";
import { iberiaTestBundle } from "./iberia-test-bundle.js";
import { iberiaTestBundleSimulation } from "./iberia-test-bundle.simulation.js";
import { testCatalog } from "./test-catalog.js";

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Shapes for ES, PT and FR only: every other zone of the bundle has no shape. */
const SHAPES = {
  type: "FeatureCollection",
  features: ["ES", "PT", "FR"].map((iso2) => ({
    properties: { iso2, name: iso2 },
    geometry: { type: "Polygon", coordinates: [] },
  })),
};

export interface Served {
  readonly bundles?: Readonly<Record<string, unknown>>;
  readonly shapes?: boolean;
}

export function fakeFetch(served: Served = {}): FetchLike {
  const bundles: Record<string, unknown> = {
    "/catalog/iberia-test.json": iberiaTestBundle,
    "/catalog/iberia-test-simulation.json": iberiaTestBundleSimulation,
    ...served.bundles,
  };
  return (url) => {
    if (url === "/catalog/index.json") return Promise.resolve(json(testCatalog));
    if (url === "/countries.geo.json") {
      return Promise.resolve(
        served.shapes === false ? new Response("", { status: 404 }) : json(SHAPES),
      );
    }
    const body = bundles[url];
    return Promise.resolve(body === undefined ? new Response("", { status: 404 }) : json(body));
  };
}

export function mountApp(path: string, served: Served = {}): ReturnType<typeof render> {
  window.history.replaceState(null, "", path);
  return render(<App fetchImpl={fakeFetch(served)} />);
}
