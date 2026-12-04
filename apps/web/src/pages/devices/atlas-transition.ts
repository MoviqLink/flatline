import type { Map as LibreMap } from "maplibre-gl";
import type { AtlasNavigation } from "./atlas-navigation.js";
export function followCamera(
  map: LibreMap,
  zone: string,
  navigation: () => AtlasNavigation | null,
) {
  const globeZoom = Math.min(3.2, map.getZoom() - 0.35);
  let center = map.getCenter();
  map.on("moveend", () => {
    const nav = navigation();
    if (!nav) return;
    const at = map.getCenter(),
      zoom = map.getZoom();
    const seed = { center: [at.lng, at.lat] as const, zoom };
    if (zoom < globeZoom) {
      nav.toWorld(seed);
      return;
    }
    const panned = at.distanceTo(center) > 100;
    center = at;
    if (!panned || zoom < 4 || !map.getLayer("atlas-land")) return;
    const hit = map.queryRenderedFeatures(map.project(at), { layers: ["atlas-land"] })[0];
    const code = hit?.properties.iso2;
    if (typeof code === "string" && code !== zone) nav.toCountry(code, seed);
  });
}
