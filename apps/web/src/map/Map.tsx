import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { Words } from "../copy/word-rule.js";
import { BeaconLayer, beaconFamilies } from "./BeaconLayer.js";
import { DROP_SOURCE, dropCollection } from "./drop-areas.js";
import { anchorsFor, fetchCountries, type ZoneAnchor } from "./countries.js";
import { domCanvas, drawHatchPattern, ensureHatch } from "./hatch.js";
import { buildMapStyle } from "./map-style.js";
import { defaultMapFactory, type MapLike, type MapProps } from "./map-types.js";
import { useMapBundle } from "./use-map-bundle.js";
import { boundsOfZones, fitter, legendLine } from "./view.js";
import {
  MAX_ZOOM,
  applyZoneStates,
  projectionFor,
  zoneVisualState,
  type ZoneVisualState,
} from "./zone-state.js";
import { ZoneLabels } from "./ZoneLabels.js";
import { useAirportSites } from "./public-airports.js";
import { ReplayHeatLayer } from "./ReplayHeatLayer.js";

export default function MapView(props: MapProps = {}): ReactElement {
  const ctx = useMapBundle();
  const bundle = ctx?.bundle ?? null;
  const { live, replayHeat } = props;
  const reduced = ctx?.reducedMotion ?? false;
  const container = useRef<HTMLDivElement>(null);
  const select = useRef<((zone: string) => void) | undefined>(undefined);
  select.current = live?.onSelect ?? ctx?.setSelectedZone;
  const [map, setMap] = useState<MapLike | null>(null);
  const [ready, setReady] = useState(false);
  const showAirports = props.publicSites !== undefined;
  useAirportSites(map, ready, props.publicSites);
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
    let fit: (() => void) | null = null;
    let span = 0;
    const setProjection = (): void => {
      const next = projectionFor(el.getBoundingClientRect().width, span);
      if (created !== null && next !== kind) {
        kind = next;
        created.setProjection({ type: next });
      }
      fit?.();
    };
    void (async () => {
      const countries = await fetchCountries(props.fetchImpl ?? ((url) => fetch(url)));
      const hatch = drawHatchPattern(props.canvasFactory ?? domCanvas);
      const families = bundle === null ? [] : beaconFamilies(bundle);
      const style = buildMapStyle(countries, "", families, {
        transitionMs: reduced ? 0 : 200,
        replayHeat: replayHeat === true,
        airports: showAirports,
      });
      const m = await (props.mapFactory ?? defaultMapFactory)({
        container: el,
        style,
        maxZoom: MAX_ZOOM,
      });
      if (cancelled) return m.remove?.();
      created = m;
      ensureHatch(m, hatch);
      m.on("styleimagemissing", () => ensureHatch(m, hatch));
      const covered = new Set(codes);
      m.on("load", () => {
        ensureHatch(m, hatch);
        const bounds = boundsOfZones(countries, codes);
        fit =
          bounds === null ? null : fitter(m, bounds, el, bundle !== null && replayHeat !== true);
        span = bounds === null ? 0 : bounds[1][0] - bounds[0][0];
        setProjection();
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
  }, [bundle, codesKey, replayHeat, showAirports]);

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

  useEffect(() => {
    if (map !== null && ready) map.getSource(DROP_SOURCE)?.setData(dropCollection(live?.drops));
  }, [map, ready, live]);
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
      {map !== null && ready && ctx !== null && replayHeat === true && (
        <ReplayHeatLayer map={map} bundle={ctx.bundle} bin={ctx.selectedBin} />
      )}
      {covering && (
        <p className="map-legend">
          <Words text={legendLine(bundle)} />
        </p>
      )}
      <p className="map-credit">
        <Words text="Made with Natural Earth" />
      </p>
    </div>
  );
}
