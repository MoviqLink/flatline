import { useEffect, useRef, useState, type ReactElement } from "react";
import { LEGEND_LINE } from "../copy/copy.js";
import { BeaconLayer, beaconFamilies } from "./BeaconLayer.js";
import { anchorsFor, fetchCountries, type FetchLike, type ZoneAnchor } from "./countries.js";
import { HATCH_IMAGE_ID, drawHatchPattern, type CanvasFactory } from "./hatch.js";
import { buildMapStyle } from "./map-style.js";
import { defaultMapFactory, type MapFactory, type MapLike } from "./map-types.js";
import { useMapBundle } from "./use-map-bundle.js";
import {
  MAX_ZOOM,
  applyZoneStates,
  projectionFor,
  zoneVisualState,
  type ZoneVisualState,
} from "./zone-state.js";
import { ZoneLabels } from "./ZoneLabels.js";

/** Test seams. The lazy chunk is rendered with no props and uses the defaults. */
export interface MapProps {
  readonly mapFactory?: MapFactory;
  readonly fetchImpl?: FetchLike;
  readonly canvasFactory?: CanvasFactory;
}

const domCanvas: CanvasFactory = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as ReturnType<CanvasFactory>;
};

/** The map chunk. Without a bundle (`/`) every country is bare land, with no label. */
export default function MapView(props: MapProps = {}): ReactElement {
  const ctx = useMapBundle();
  const bundle = ctx?.bundle ?? null;
  const reduced = ctx?.reducedMotion ?? false;
  const container = useRef<HTMLDivElement>(null);
  const select = useRef(ctx?.setSelectedZone);
  select.current = ctx?.setSelectedZone;
  const [map, setMap] = useState<MapLike | null>(null);
  const [ready, setReady] = useState(false);
  const [shapes, setShapes] = useState<ReadonlySet<string>>(new Set());
  const [anchors, setAnchors] = useState<readonly ZoneAnchor[]>([]);
  const [failure, setFailure] = useState<Error | null>(null);
  if (failure !== null) throw failure;

  useEffect(() => {
    const el = container.current;
    if (el === null) return;
    let cancelled = false;
    let created: MapLike | null = null;
    let kind: string | null = null;
    const setProjection = (): void => {
      const next = projectionFor(el.getBoundingClientRect().width);
      if (created !== null && next !== kind) {
        kind = next;
        created.setProjection({ type: next });
      }
    };
    void (async () => {
      const countries = await fetchCountries(props.fetchImpl ?? ((url) => fetch(url)));
      const hatch = drawHatchPattern(props.canvasFactory ?? domCanvas);
      const families = bundle === null ? [] : beaconFamilies(bundle);
      const style = buildMapStyle(countries, "", families, { transitionMs: reduced ? 0 : 200 });
      const m = await (props.mapFactory ?? defaultMapFactory)({
        container: el,
        style,
        maxZoom: MAX_ZOOM,
      });
      if (cancelled) return m.remove?.();
      created = m;
      const covered = new Set(bundle?.zones ?? []);
      m.on("load", () => {
        m.addImage(HATCH_IMAGE_ID, hatch);
        setProjection();
        setShapes(new Set(countries.features.map((f) => f.properties.iso2)));
        setAnchors(anchorsFor(countries, bundle?.zones ?? []));
        setReady(true);
      });
      if (bundle !== null) {
        m.on("click", "countries-fill", (e) => {
          const zone = e.features?.[0]?.properties?.["iso2"];
          if (typeof zone === "string" && covered.has(zone)) select.current?.(zone);
        });
      }
      window.addEventListener("resize", setProjection);
      setMap(m);
    })().catch((e: unknown) => {
      if (!cancelled) setFailure(e instanceof Error ? e : new Error(String(e)));
    });
    return () => {
      cancelled = true;
      window.removeEventListener("resize", setProjection);
      created?.remove?.();
    };
    // The map is made once per bundle. Bin changes are applied by the effect below.
  }, [bundle]);

  const bin = ctx?.selectedBin;
  useEffect(() => {
    if (map === null || !ready || bundle === null || bin === undefined) return;
    const states: Record<string, ZoneVisualState> = {};
    for (const zone of bundle.zones) {
      if (shapes.has(zone)) states[zone] = zoneVisualState(bundle.results[zone]?.[String(bin)]);
    }
    applyZoneStates(map, states);
  }, [map, ready, bundle, bin, shapes]);

  return (
    <div className="map">
      <div className="map-canvas" ref={container} />
      {map !== null && ready && bundle !== null && <ZoneLabels map={map} anchors={anchors} />}
      {map !== null && ready && ctx !== null && (
        <BeaconLayer map={map} bundle={ctx.bundle} bin={ctx.selectedBin} on={ctx.beaconLayersOn} />
      )}
      {bundle !== null && <p className="map-legend">{LEGEND_LINE}</p>}
      <p className="map-credit">Made with Natural Earth</p>
    </div>
  );
}
