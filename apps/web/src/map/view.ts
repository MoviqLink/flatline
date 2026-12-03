// The opening view of a map: fit to the zones, with padding, never closer than the zoom cap.
import { mainBoxOf, type CountryCollection } from "./countries.js";
import { LEGEND_LINE, LIVE_LEGEND_LINE } from "../copy/copy.js";
import type { FitPadding, MapLike } from "./map-types.js";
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

export const OVERLAY_WIDTH_PX = 440;
export const OVERLAY_HEIGHT_PX = 320;

/** Room to keep clear of the replay overlay. Small maps and maps with no overlay get the plain margin. */
export function fitPadding(mapWidth: number, overlay: boolean, mapHeight = Infinity): FitPadding {
  const p = FIT_PADDING_PX;
  const plain = { top: p, right: p, bottom: p, left: p };
  if (!overlay || mapWidth < 640 || mapHeight < 640) return plain;
  if (mapWidth >= 960) return { ...plain, left: OVERLAY_WIDTH_PX + p };
  return { ...plain, top: OVERLAY_HEIGHT_PX + p };
}

/** Fits once, and returns a function that fits again only when the padding has changed. */
export function fitter(
  map: MapLike,
  bounds: Bounds,
  el: HTMLElement,
  overlay: boolean,
): () => void {
  let last = "";
  return () => {
    const r = el.getBoundingClientRect();
    const on = overlay && window.innerWidth >= 900;
    const padding = fitPadding(r.width, on, r.height);
    const key = JSON.stringify(padding);
    if (key === last) return;
    last = key;
    map.fitBounds(bounds, { padding, maxZoom: MAX_ZOOM, duration: 0 });
  };
}

/** A map with no bundle, or with the live bundle, carries the live legend. */
export const legendLine = (bundle: { readonly kind: string } | null): string =>
  bundle === null || bundle.kind === "live" ? LIVE_LEGEND_LINE : LEGEND_LINE;
