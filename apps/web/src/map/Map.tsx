import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { LEGEND_LINE, LIVE_LEGEND_LINE } from "../copy/copy.js";
import { BeaconLayer, beaconFamilies } from "./BeaconLayer.js";
import {
  anchorsFor,
  fetchCountries,
  type CountryCollection,
  type FetchLike,
  type ZoneAnchor,
} from "./countries.js";
import { drawHatchPattern, ensureHatch, type CanvasFactory } from "./hatch.js";
import type { LiveMapProps } from "./live-zones.js";
import { buildMapStyle } from "./map-style.js";
import { defaultMapFactory, type MapFactory, type MapLike } from "./map-types.js";
import { useMapBundle } from "./use-map-bundle.js";
import { FIT_OPTIONS, boundsOfZones } from "./view.js";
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
  /** The live reading, drawn without a bundle: zones, their states and a click handler. */
  readonly live?: LiveMapProps;
}

const domCanvas: CanvasFactory = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as ReturnType<CanvasFactory>;
};

/** The map chunk. Without a bundle or a live reading every country is bare land, with no label. */
export default function MapView(props: MapProps = {}): ReactElement {
  const ctx = useMapBundle();
  const bundle = ctx?.bundle ?? null;
  const live = props.live;
  const reduced = ctx?.reducedMotion ?? false;
  const container = useRef<HTMLDivElement>(null);
  const select = useRef<((zone: string) => void) | undefined>(undefined);
  select.current = live?.onSelect ?? ctx?.setSelectedZone;
  const [map, setMap] = useState<MapLike | null>(null);
  const [ready, setReady] = useState(false);
  const [shapes, setShapes] = useState<ReadonlySet<string>>(new Set());
  const [anchors, setAnchors] = useState<readonly ZoneAnchor[]>([]);
  const [failure, setFailure] = useState<Error | null>(null);
  if (failure !== null) throw failure;
  const codes = bundle?.zones ?? live?.zones.map((z) => z.code) ?? [];
  const codesKey = codes.join(",");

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
      const countries: CountryCollection = await fetchCountries(
        props.fetchImpl ?? ((url) => fetch(url)),
      );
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
      // The image goes in before any layer that uses it, and again whenever the library asks.
      ensureHatch(m, hatch);
      m.on("styleimagemissing", () => ensureHatch(m, hatch));
      const covered = new Set(codes);
      m.on("load", () => {
        ensureHatch(m, hatch);
        setProjection();
        const bounds = boundsOfZones(countries, codes);
        if (bounds !== null) m.fitBounds(bounds, FIT_OPTIONS);
        setShapes(new Set(countries.features.map((f) => f.properties.iso2)));
        setAnchors(anchorsFor(countries, codes));
        setReady(true);
      });
      if (bundle !== null || live !== undefined) {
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
    // The map is made once per set of zones. Bin and level changes are applied by the effect below.
  }, [bundle, codesKey]);

  const bin = ctx?.selectedBin;
  useEffect(() => {
    if (map === null || !ready) return;
    const states: Record<string, ZoneVisualState> = {};
    if (bundle !== null && bin !== undefined) {
      for (const zone of bundle.zones) {
        if (shapes.has(zone)) states[zone] = zoneVisualState(bundle.results[zone]?.[String(bin)]);
      }
    } else if (live !== undefined) {
      for (const z of live.zones) if (shapes.has(z.code)) states[z.code] = z.state;
    }
    applyZoneStates(map, states);
  }, [map, ready, bundle, bin, shapes, live]);

  const rank = useMemo(
    () => Object.fromEntries(live?.zones.map((z) => [z.code, z.rank]) ?? []),
    [live],
  );
  const covering = bundle !== null || live !== undefined;
  return (
    <div className="map">
      <div className="map-canvas" ref={container} />
      {map !== null && ready && covering && <ZoneLabels map={map} anchors={anchors} rank={rank} />}
      {map !== null && ready && ctx !== null && (
        <BeaconLayer map={map} bundle={ctx.bundle} bin={ctx.selectedBin} on={ctx.beaconLayersOn} />
      )}
      {covering && <p className="map-legend">{bundle === null ? LIVE_LEGEND_LINE : LEGEND_LINE}</p>}
      <p className="map-credit">Made with Natural Earth</p>
    </div>
  );
}
