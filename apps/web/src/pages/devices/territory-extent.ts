import type { Region } from "./country-regions.js";
import { mainBoxOf, type CountryFeature } from "../../map/countries.js";
import type { Position } from "./territory-layout.js";

export interface TerritoryExtent {
  readonly w: number;
  readonly e: number;
  readonly s: number;
  readonly n: number;
}

const boundsAt = (point: Position): TerritoryExtent => ({
  w: point.longitude,
  e: point.longitude,
  s: point.latitude,
  n: point.latitude,
});

function remote(point: Position, main: TerritoryExtent): boolean {
  const horizontal = Math.max(1.2, (main.e - main.w) * 0.18);
  const vertical = Math.max(0.8, (main.n - main.s) * 0.18);
  return (
    point.longitude < main.w - horizontal ||
    point.longitude > main.e + horizontal ||
    point.latitude < main.s - vertical ||
    point.latitude > main.n + vertical
  );
}

export function countryHasRemoteAreas(
  feature: CountryFeature | undefined,
  locations: readonly Position[],
) {
  const main = feature ? mainBoxOf(feature) : null;
  return main !== null && locations.some((location) => remote(location, main));
}

export function territoryExtent(
  feature: CountryFeature | undefined,
  locations: readonly Position[],
  all: boolean,
  focus: Position | null,
): TerritoryExtent | null {
  const main = feature ? mainBoxOf(feature) : null;
  if (main !== null && !all) {
    if (!focus || !remote(focus, main)) return main;
    const { longitude, latitude } = focus;
    return { w: longitude - 1.1, e: longitude + 1.1, s: latitude - 0.9, n: latitude + 0.9 };
  }
  let bounds = main ?? (locations[0] ? boundsAt(locations[0]) : null);
  if (!bounds) return null;
  for (const point of locations) {
    bounds = {
      w: Math.min(bounds.w, point.longitude),
      e: Math.max(bounds.e, point.longitude),
      s: Math.min(bounds.s, point.latitude),
      n: Math.max(bounds.n, point.latitude),
    };
  }
  return bounds;
}

export function regionalExtremes(regions: readonly Region[]): Position[] {
  return regions.flatMap((region) =>
    region.geometry.coordinates.flatMap((polygon) => {
      const ring = polygon[0];
      if (!ring?.length) return [];
      let w = Infinity,
        s = Infinity,
        e = -Infinity,
        n = -Infinity;
      for (const [longitude, latitude] of ring) {
        w = Math.min(w, longitude);
        e = Math.max(e, longitude);
        s = Math.min(s, latitude);
        n = Math.max(n, latitude);
      }
      return [
        { longitude: w, latitude: s },
        { longitude: e, latitude: n },
      ];
    }),
  );
}
