// The opening view of a map: fit to the zones, with padding, never closer than the zoom cap.
import { mainBoxOf, type CountryCollection } from "./countries.js";
import { MAX_ZOOM } from "./zone-state.js";

export const FIT_PADDING_PX = 48;

export type Bounds = readonly [readonly [number, number], readonly [number, number]];

/** South-west and north-east corners of the main land of the given zones. Null when none has a shape. */
export function boundsOfZones(
  countries: CountryCollection,
  zones: readonly string[],
): Bounds | null {
  const wanted = new Set(zones);
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  for (const f of countries.features) {
    if (!wanted.has(f.properties.iso2)) continue;
    const box = mainBoxOf(f);
    if (box === null) continue;
    w = Math.min(w, box.w);
    e = Math.max(e, box.e);
    s = Math.min(s, box.s);
    n = Math.max(n, box.n);
  }
  return w === Infinity
    ? null
    : [
        [w, s],
        [e, n],
      ];
}

export const FIT_OPTIONS = { padding: FIT_PADDING_PX, maxZoom: MAX_ZOOM, duration: 0 } as const;
