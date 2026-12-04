import { Marker, type Map as LibreMap } from "maplibre-gl";
import type { CountryCollection } from "../../map/countries.js";
import { anchorsFor } from "../../map/countries.js";
import { zoneName } from "../../copy/zone-name.js";
import type { Language } from "../../i18n/translate.js";

export function focusedGlobe(
  map: LibreMap,
  shapes: CountryCollection,
  code: string | undefined,
  lang: Language,
  enter: (code: string) => void,
) {
  const anchor = code ? anchorsFor(shapes, [code])[0] : null;
  let marker: Marker | undefined;
  if (anchor && code) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "atlas-country-marker";
    button.textContent = zoneName(code, lang);
    button.onclick = (event) => {
      event.stopPropagation();
      enter(code);
    };
    marker = new Marker({ element: button }).setLngLat([anchor.lng, anchor.lat]).addTo(map);
    map.setCenter([anchor.lng, anchor.lat]);
  }
  let frame = 0;
  let last = 0;
  const spin = (t: number) => {
    if (last && map.getZoom() < 3 && !document.hidden) {
      const c = map.getCenter();
      map.setCenter([c.lng + Math.min(t - last, 100) * 0.0007, c.lat]);
    }
    last = t;
    frame = requestAnimationFrame(spin);
  };
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) frame = requestAnimationFrame(spin);
  const stop = () => cancelAnimationFrame(frame);
  const canvas = map.getContainer();
  canvas.addEventListener("pointerdown", stop, { once: true });
  canvas.addEventListener("wheel", stop, { once: true });
  map.once("remove", () => {
    stop();
    marker?.remove();
    canvas.removeEventListener("pointerdown", stop);
    canvas.removeEventListener("wheel", stop);
  });
}
