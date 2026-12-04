import type { Map as LibreMap } from "maplibre-gl";
import { STREET_ZOOM, STREET_BOUNDS } from "./atlas-streets.js";
export function streetDetailNote(map: LibreMap, spanish: boolean) {
  const box = document.createElement("div");
  box.className = "atlas-detail-note";
  const credits = document.createElement("a");
  credits.href = "/sources#basemap-credits";
  credits.textContent = spanish ? "Créditos" : "Credits";
  const label = document.createElement("span");
  label.textContent = spanish
    ? "Sin callejero local en esta zona"
    : "Street map unavailable in this area";
  const update = () => {
    const [west, south, east, north] = STREET_BOUNDS;
    const c = map.getCenter();
    const inside = west <= c.lng && c.lng <= east && south <= c.lat && c.lat <= north;
    box.hidden = map.getZoom() < STREET_ZOOM;
    box.replaceChildren(inside ? credits : label);
  };
  map.getContainer().appendChild(box);
  map.on("moveend", update);
  update();
  map.once("remove", () => box.remove());
}
