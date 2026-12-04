import "./atlas-provinces.css";
import { LngLatBounds, Marker, type Map as LibreMap } from "maplibre-gl";
import type { Language } from "../../i18n/translate.js";
import { regionOf, type Region } from "./country-regions.js";
import type { TerritoryNode } from "./territory-types.js";

export function groupProvinces(regions: readonly Region[], nodes: readonly TerritoryNode[]) {
  const groups = new Map<
    string,
    {
      anchor: [number, number];
      ids: Set<string>;
      bounds: LngLatBounds;
      name: string;
      english: string;
    }
  >();
  const cache = new Map<string, Region | undefined>();
  for (const n of nodes) {
    const key = n.longitude + "," + n.latitude;
    if (!cache.has(key)) cache.set(key, regionOf(regions, n.longitude, n.latitude));
    const r = cache.get(key);
    const id = r?.id ?? "unassigned";
    const group = groups.get(id) ?? {
      anchor: r
        ? ([...r.properties.anchor] as [number, number])
        : ([n.longitude, n.latitude] as [number, number]),
      ids: new Set<string>(),
      bounds: new LngLatBounds(),
      name: r?.properties.es ?? "Sin región asignada",
      english: r?.properties.en ?? "Unassigned region",
    };
    group.ids.add(n.id);
    group.bounds.extend([n.longitude, n.latitude]);
    groups.set(id, group);
  }
  return groups;
}
export function provinceMarkers(
  map: LibreMap,
  groups: ReturnType<typeof groupProvinces>,
  language: Language,
  enter: (region: string) => void,
) {
  const markers: Marker[] = [];
  for (const [id, group] of groups) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "atlas-province-marker";
    const label = language === "es" ? group.name : group.english;
    button.setAttribute(
      "aria-label",
      label + " · " + group.ids.size + (language === "es" ? " dispositivos" : " devices"),
    );
    const count = document.createElement("b");
    count.textContent = String(group.ids.size);
    const name = document.createElement("span");
    name.textContent = label;
    button.append(count, name);
    button.onclick = (event) => {
      event.stopPropagation();
      enter(id);
      map.fitBounds(group.bounds, { padding: 45, maxZoom: 12, duration: 450 });
    };
    markers.push(new Marker({ element: button }).setLngLat(group.anchor).addTo(map));
  }
  return () => {
    for (const marker of markers) marker.remove();
  };
}

export function fitProvinces(map: LibreMap, groups: ReturnType<typeof groupProvinces>) {
  const box = new LngLatBounds();
  for (const group of groups.values()) box.extend(group.bounds);
  if (!box.isEmpty()) map.fitBounds(box, { padding: 38, maxZoom: 9 });
}
