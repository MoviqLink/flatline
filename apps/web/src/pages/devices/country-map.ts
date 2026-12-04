import { Map as LibreMap, NavigationControl, ScaleControl, setWorkerUrl } from "maplibre-gl";
import worker from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { territoryExtent } from "./territory-extent.js";
import type { CountryFeature } from "../../map/countries.js";
import type { Translate } from "../../i18n/translate.js";
import {
  atlasNavigationLocale,
  atlasTiltControl,
  MAX_ATLAS_PITCH,
} from "./atlas-camera-controls.js";
import type { CameraSeed } from "./atlas-camera.js";
import { atlasStyle } from "./atlas-style.js";
import { TOKENS as C } from "../../styles/tokens.js";
export const meshColors = {
  reporting: C["--stable"],
  quiet: C["--confirmed"],
  unknown: C["--stale"],
  edge: C["--signal"],
  selected: C["--light"],
};
function viewFromAddress(): CameraSeed | undefined {
  if (!/^\/grid\/[A-Z]{2}\/?$/.test(location.pathname)) return;
  const raw = new URLSearchParams(location.search).get("view");
  if (!raw || !/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?,\d+(?:\.\d+)?$/.test(raw)) return;
  const [lat, lon, zoom] = raw.split(",").map(Number) as [number, number, number];
  if (Math.abs(lat) > 85 || Math.abs(lon) > 180 || zoom > 19) return;
  return { center: [lon, lat], zoom };
}
export function countryMap(
  container: HTMLElement,
  feature: CountryFeature,
  seed: CameraSeed | undefined,
  t: Translate,
  chooseAngle: (pitch: number) => void,
) {
  seed ??= viewFromAddress();
  setWorkerUrl(worker);
  const extent = territoryExtent(feature, [], false, null);
  const map = new LibreMap({
    container,
    style: atlasStyle(),
    maxZoom: 19,
    maxPitch: MAX_ATLAS_PITCH,
    attributionControl: false,
    locale: atlasNavigationLocale(t),
    ...(seed
      ? { center: [seed.center[0], seed.center[1]], zoom: seed.zoom }
      : extent
        ? {
            bounds: [
              [extent.w, extent.s],
              [extent.e, extent.n],
            ],
            fitBoundsOptions: { padding: 38, maxZoom: 10 },
          }
        : {}),
  });
  map.addControl(new NavigationControl(), "bottom-right");
  map.addControl(atlasTiltControl(t, chooseAngle), "bottom-right");
  map.addControl(new ScaleControl({ unit: "metric" }), "bottom-left");
  return map;
}
export function meshBase(map: LibreMap, mesh: boolean) {
  if (map.getLayer("atlas-region-ground"))
    map.setPaintProperty(
      "atlas-region-ground",
      "fill-color",
      mesh ? C["--panel"] : C["--atlas-land"],
    );
  map.setPaintProperty("atlas-water", "background-color", mesh ? C["--land"] : C["--atlas-water"]);
  map.setPaintProperty("atlas-land", "fill-color", mesh ? C["--panel"] : C["--atlas-land"]);
}
