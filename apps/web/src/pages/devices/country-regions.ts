import { useEffect, useState } from "react";
import { useFetch } from "../../data/FetchContext.js";
import type { FetchLike } from "../../data/loaders.js";
import type { Language } from "../../i18n/translate.js";

export type Coord = readonly [number, number];
type Ring = readonly Coord[];
export interface Region {
  readonly id: string;
  readonly properties: {
    readonly en: string;
    readonly es: string;
    readonly short: string;
    readonly anchor: Coord;
  };
  readonly geometry: {
    readonly type: "MultiPolygon";
    readonly coordinates: readonly (readonly Ring[])[];
  };
}
const empty: readonly Region[] = [];
const files = new WeakMap<FetchLike, Map<string, Promise<readonly Region[]>>>();
const coordinate = (p: unknown): p is Coord =>
  Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);

async function readFile(fetcher: FetchLike, zone: string): Promise<readonly Region[]> {
  const response = await fetcher(`/regions/${zone}.geojson`);
  if (!response.ok) throw Error("Country geometry unavailable");
  const file = await response.json();
  if (
    file?.type !== "FeatureCollection" ||
    file.countryCode !== zone ||
    !Array.isArray(file.features)
  )
    return empty;
  return file.features.filter(
    (f: Region) =>
      typeof f?.id === "string" &&
      typeof f.properties?.en === "string" &&
      typeof f.properties?.es === "string" &&
      coordinate(f.properties.anchor) &&
      f.geometry?.type === "MultiPolygon" &&
      Array.isArray(f.geometry.coordinates) &&
      f.geometry.coordinates.every(
        (poly) =>
          Array.isArray(poly) &&
          poly.every((ring) => Array.isArray(ring) && ring.length >= 4 && ring.every(coordinate)),
      ),
  );
}

/** One geodata request per country per fetch context. Failed requests can be retried on revisit. */
export function useCountryRegions(zone: string): readonly Region[] {
  const fetcher = useFetch();
  const [loaded, setLoaded] = useState<{ zone: string; regions: readonly Region[] } | null>(null);
  useEffect(() => {
    let active = true;
    if (!/^[A-Z]{2}$/.test(zone)) return;
    let cache = files.get(fetcher);
    if (!cache) {
      cache = new Map();
      files.set(fetcher, cache);
    }
    const entry = cache.get(zone) ?? readFile(fetcher, zone);
    cache.set(zone, entry);
    entry.then(
      (regions) => {
        if (active) setLoaded({ zone, regions });
      },
      () => {
        if (cache.get(zone) === entry) cache.delete(zone);
        if (active) setLoaded({ zone, regions: empty });
      },
    );
    return () => {
      active = false;
    };
  }, [zone, fetcher]);
  return loaded?.zone === zone ? loaded.regions : empty;
}

const bounds = new WeakMap<Ring, readonly [number, number, number, number]>();
function inside(ring: Ring, x: number, y: number): boolean {
  let extent = bounds.get(ring);
  if (!extent) {
    let w = Infinity,
      s = Infinity,
      e = -Infinity,
      n = -Infinity;
    for (const [lon, lat] of ring) {
      w = Math.min(lon, w);
      s = Math.min(lat, s);
      e = Math.max(lon, e);
      n = Math.max(lat, n);
    }
    extent = [w, s, e, n];
    bounds.set(ring, extent);
  }
  if (x < extent[0] || y < extent[1] || x > extent[2] || y > extent[3]) return false;
  let isInside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i]!,
      [c, d] = ring[j]!;
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) isInside = !isInside;
  }
  return isInside;
}
export function regionOf(regions: readonly Region[], x: number, y: number): Region | undefined {
  return regions.find((r) =>
    r.geometry.coordinates.some(
      (poly) =>
        poly[0] && inside(poly[0], x, y) && !poly.slice(1).some((hole) => inside(hole, x, y)),
    ),
  );
}
export function regionAt(
  regions: readonly Region[],
  longitude: number,
  latitude: number,
  language: Language,
): string | null {
  return regionOf(regions, longitude, latitude)?.properties[language] ?? null;
}
