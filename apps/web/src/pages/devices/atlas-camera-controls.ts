import type { IControl, Map as LibreMap } from "maplibre-gl";
import type { Translate } from "../../i18n/translate.js";
import "./atlas-camera.css";

export const ANGLED_PITCH = 48;
export const MAX_ATLAS_PITCH = 80;

export const atlasNavigationLocale = (t: Translate) => ({
  "Map.Title": t("Map"),
  "NavigationControl.ZoomIn": t("Zoom in"),
  "NavigationControl.ZoomOut": t("Zoom out"),
  "NavigationControl.ResetBearing": t("Reset map bearing"),
});

export function atlasTiltControl(t: Translate, choose: (pitch: number) => void): IControl {
  const group = document.createElement("div");
  group.className = "maplibregl-ctrl maplibregl-ctrl-group atlas-camera-group";
  const name = document.createElement("span");
  name.className = "atlas-tilt-heading";
  const label = t("Map tilt");
  name.textContent = label;
  const value = document.createElement("output");
  value.setAttribute("aria-hidden", "true");
  name.append(value);
  const slider = document.createElement("input");
  slider.type = "range";
  slider.setAttribute("aria-label", label);
  slider.className = "atlas-tilt";
  slider.min = "0";
  slider.max = String(MAX_ATLAS_PITCH);
  slider.step = "1";
  const bounds = document.createElement("span");
  bounds.className = "atlas-tilt-bounds";
  bounds.setAttribute("aria-hidden", "true");
  for (const limit of [slider.min, slider.max]) {
    const marker = document.createElement("span");
    marker.textContent = limit + "°";
    bounds.append(marker);
  }
  group.append(name, slider, bounds);
  let map: LibreMap | null = null;
  const syncPitch = () => {
    const degrees = Math.round(map?.getPitch() ?? 0);
    slider.value = String(degrees);
    slider.setAttribute("aria-valuetext", t("{value} degrees", { value: degrees }));
    value.textContent = degrees + "°";
  };
  slider.addEventListener("input", () => {
    const pitch = slider.valueAsNumber;
    if (!Number.isFinite(pitch)) return;
    choose(pitch);
    map?.setPitch(pitch);
    syncPitch();
  });
  return {
    onAdd(instance) {
      map = instance;
      syncPitch();
      instance.on("pitch", syncPitch);
      return group;
    },
    onRemove() {
      map?.off("pitch", syncPitch);
      map = null;
      group.remove();
    },
  };
}
