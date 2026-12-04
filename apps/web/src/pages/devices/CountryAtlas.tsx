import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import type { Map as LibreMap, GeoJSONSource } from "maplibre-gl";
import { countryMap } from "./country-map.js";
import "maplibre-gl/dist/maplibre-gl.css";
import { useLanguage } from "../../i18n/LanguageContext.js";
import type { CameraSeed } from "./atlas-camera.js";
import { fitProvinces, groupProvinces, provinceMarkers } from "./atlas-provinces.js";
import { addDevicePoints, asPoints, clickedPoint } from "./atlas-points.js";
import { useAtlasNavigation } from "./atlas-navigation.js";
import { streetDetailNote } from "./atlas-detail-note.js";
import { followCamera } from "./atlas-transition.js";
import { addLocalHeat } from "./atlas-heat.js";
import { addRegions, regionData } from "./atlas-regions.js";
import { useCountryRegions } from "./country-regions.js";
import type { CountryFeature } from "../../map/countries.js";
import type { TerritoryNode, Presence } from "./territory-types.js";
import type { NetworkLayer } from "./mesh/gpu-network.js";
import { useAtlasMesh } from "./useAtlasMesh.js";

export default function CountryAtlas(props: {
  zone: string;
  feature: CountryFeature | undefined;
  nodes: readonly TerritoryNode[];
  statuses: readonly Presence[];
  dropped: ReadonlySet<number>;
  selected: string | null;
  entryCamera?: CameraSeed | undefined;
  mesh: boolean;
  flatStart: boolean;
  showDevices: boolean;
  onSelect: (id: string) => void;
  onFailure: () => void;
}): ReactElement {
  const { language, t } = useLanguage();
  const navigation = useAtlasNavigation();
  const navRef = useRef(navigation);
  navRef.current = navigation;
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<LibreMap | null>(null);
  const network = useRef<NetworkLayer | null>(null);
  const angleChoice = useRef<number | null>(props.flatStart ? 0 : null);
  const [ready, setReady] = useState(false);
  const latest = useRef(props);
  latest.current = props;
  const regions = useCountryRegions(props.zone);
  const detailSeed =
    Boolean(props.entryCamera && props.entryCamera.zoom >= 7) ||
    new URLSearchParams(location.search).has("view");
  const [province, setProvince] = useState<string | null>(detailSeed ? "*" : null);
  const groups = useMemo(() => groupProvinces(regions, props.nodes), [regions, props.nodes]);
  const points = useMemo(
    () =>
      asPoints(
        props.nodes,
        props.statuses,
        !props.showDevices && !props.mesh && province ? groups.get(province)?.ids : undefined,
      ),
    [props.nodes, props.statuses, province, groups, props.mesh, props.showDevices],
  );
  const polygons = useMemo(() => regionData(regions), [regions]);
  const { zone, feature, entryCamera } = props;
  useEffect(() => {
    if (!host.current || !feature) return;
    let map: LibreMap;
    try {
      map = countryMap(host.current, feature, entryCamera, t, (pitch) => {
        angleChoice.current = pitch;
      });
    } catch {
      latest.current.onFailure();
      return;
    }
    instance.current = map;
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(host.current);
    map.on("load", () => {
      map.setProjection({ type: "mercator" });
      addRegions(map, zone, language);
      addDevicePoints(map);
      streetDetailNote(map, language === "es");
      followCamera(map, zone, () => navRef.current);
      const initialZoom = map.getZoom();
      map.on("zoomend", () => {
        if (latest.current.mesh || latest.current.showDevices) return;
        if (map.getZoom() > initialZoom + 1.35) setProvince((p) => p ?? "*");
      });
      setReady(true);
    });
    map.on("click", (event) => {
      const current = latest.current;
      if (current.mesh && network.current) {
        const id = network.current.pick(event.point.x, event.point.y, current.selected);
        if (id) current.onSelect(id);
      } else if (map.getLayer("atlas-single")) {
        clickedPoint(map, event.point, current.selected, current.onSelect);
      }
    });
    return () => {
      observer.disconnect();
      instance.current = null;
      network.current = null;
      map.remove();
      setReady(false);
    };
  }, [zone, feature, entryCamera, language, t]);
  useEffect(() => {
    if (!ready) return;
    instance.current?.getSource<GeoJSONSource>("atlas-devices")?.setData(points);
    instance.current?.getSource<GeoJSONSource>("atlas-regions")?.setData(polygons);
  }, [ready, points, polygons]);
  useAtlasMesh({ instance, network, angleChoice, ready, props, latest });
  useEffect(() => {
    const map = instance.current;
    if (!ready || !props.mesh || !map?.getLayer("atlas-region-border")) return;
    return addLocalHeat(map, props.nodes, props.statuses);
  }, [ready, props.mesh, props.nodes, props.statuses]);
  useEffect(() => {
    const map = instance.current;
    if (!ready || !map?.getLayer("atlas-single")) return;
    const show = props.showDevices || Boolean(province) || regions.length === 0;
    map.setLayoutProperty("atlas-single", "visibility", show && !props.mesh ? "visible" : "none");
    if (!props.mesh && !show) return provinceMarkers(map, groups, language, setProvince);
  }, [ready, props.mesh, props.showDevices, groups, language, province, regions]);
  function backToRegions() {
    setProvince(null);
    if (instance.current) fitProvinces(instance.current, groups);
  }
  return (
    <>
      {province && !props.mesh && !props.showDevices && (
        <button type="button" className="atlas-back" onClick={backToRegions}>
          {language === "es" ? "Ver regiones" : "Show regions"}
        </button>
      )}
      <div
        ref={host}
        className="atlas-canvas"
        aria-label={language === "es" ? "Mapa de dispositivos" : "Device map"}
      />
    </>
  );
}
