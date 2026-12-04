import { focusedGlobe } from "./globe-motion.js";
import worker from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef, useState, type ReactElement } from "react";
import {
  Map as LibreMap,
  NavigationControl,
  setWorkerUrl,
  Popup,
  type MapGeoJSONFeature,
  type MapMouseEvent,
} from "maplibre-gl";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { zoneName } from "../../copy/zone-name.js";
import type { CountryCollection } from "../../map/countries.js";
import { atlasNavigationLocale } from "./atlas-camera-controls.js";
import type { CameraSeed } from "./atlas-camera.js";
import { inventorySummary, type AtlasIndex } from "./world-atlas-data.js";
import { WORLD_COUNTRY_LAYER, WORLD_COUNT_LAYER, worldAtlasStyle } from "./world-atlas-style.js";
import "maplibre-gl/dist/maplibre-gl.css";
import "./world-device-atlas.css";

const NATION_ZOOM = 4.7;

function learnedCode(feature: MapGeoJSONFeature | undefined): string | undefined {
  const value = feature?.properties["code"] ?? feature?.properties["iso2"];
  return typeof value === "string" ? value : undefined;
}

export default function WorldDeviceAtlas(props: {
  readonly focusCountry?: string | undefined;
  readonly shapes: CountryCollection | null;
  readonly index: AtlasIndex | null;
  readonly entryCamera?: CameraSeed | undefined;
  readonly codes: readonly string[];
  readonly onCountry: (code: string, camera?: CameraSeed) => void;
}): ReactElement {
  const { t, language } = useLanguage();
  const canvas = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState(false);
  const { shapes, index, codes, onCountry, entryCamera } = props;
  const codeKey = codes.join(",");
  const summary = index ? inventorySummary(index, t) : null;
  useEffect(() => {
    if (!canvas.current || !shapes) return;
    let map: LibreMap;
    try {
      if (typeof WebGL2RenderingContext === "undefined") throw Error("WebGL 2 unavailable");
      setWorkerUrl(worker);
      map = new LibreMap({
        container: canvas.current,
        style: worldAtlasStyle(
          shapes,
          index?.countries ?? [],
          codeKey.split(",").filter(Boolean),
          language,
        ),
        center: entryCamera ? [...entryCamera.center] : [4, 28],
        zoom:
          entryCamera?.zoom ?? Math.max(0.85, 1.7 + Math.log2(canvas.current.clientHeight / 620)),
        minZoom: 0.4,
        maxZoom: 6,
        attributionControl: false,
        locale: atlasNavigationLocale(t),
        renderWorldCopies: false,
      });
    } catch {
      setUnavailable(true);
      return;
    }
    const selectable = new Set(codeKey.split(","));
    const popup = new Popup({ closeButton: false, focusAfterOpen: false, offset: 14 });
    map.addControl(new NavigationControl(), "top-right");
    const markers = (point: MapMouseEvent["point"]) =>
      map.queryRenderedFeatures(point, { layers: [WORLD_COUNT_LAYER, WORLD_COUNTRY_LAYER] });
    const seed = (): CameraSeed | undefined => {
      const zoom = map.getZoom();
      const p = map.getCenter();
      return zoom >= NATION_ZOOM ? { center: [p.lng, p.lat], zoom } : undefined;
    };
    const open = (country: string | undefined) => {
      if (country && selectable.has(country)) onCountry(country, seed());
    };
    const click = (event: MapMouseEvent) => {
      const [hit] = markers(event.point);
      open(learnedCode(hit));
    };
    const hover = (event: MapMouseEvent) => {
      const [hit] = markers(event.point);
      if (!hit) {
        map.getCanvas().style.cursor = "";
        popup.remove();
        return;
      }
      map.getCanvas().style.cursor = "pointer";
      const code = learnedCode(hit);
      const count = hit.properties["inventoryTotal"] ?? hit.properties["count"];
      if (typeof count !== "number") {
        popup.remove();
        return;
      }
      const label = code ? zoneName(code, language) : t("Grouped countries");
      popup
        .setText(`${label} · ${t("{count} mapped devices", { count })}`)
        .setLngLat(event.lngLat)
        .addTo(map);
    };
    map.on("load", () => {
      focusedGlobe(map, shapes, props.focusCountry, language, open);
      map.on("click", click);
      map.on("mousemove", hover);
      map.on("zoomend", () => {
        if (map.getZoom() < NATION_ZOOM) return;
        map.once("render", () => {
          const center = map.project(map.getCenter());
          const [country] = map.queryRenderedFeatures(center, { layers: [WORLD_COUNTRY_LAYER] });
          open(learnedCode(country));
        });
        map.triggerRepaint();
      });
    });
    return () => {
      popup.remove();
      map.remove();
    };
  }, [shapes, index, codeKey, language, t, onCountry, entryCamera, props.focusCountry]);
  return (
    <div className="world-device-atlas" role="region" aria-label={t("World device atlas")}>
      {summary && <p className="small">{summary}</p>}
      {unavailable ? (
        props.focusCountry ? (
          <button onClick={() => onCountry(props.focusCountry!)}>
            {zoneName(props.focusCountry, language)}
          </button>
        ) : (
          <p>{t("The globe is unavailable. Choose a country from the list.")}</p>
        )
      ) : (
        <div ref={canvas} className="world-device-surface" />
      )}
    </div>
  );
}
