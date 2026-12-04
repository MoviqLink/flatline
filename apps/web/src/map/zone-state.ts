// Per-zone visual state, projection choice and zoom cap. Pure; maplibre-gl is not imported.
import type { ZoneResult } from "@flatline/catalog-types";
import { isHatched } from "../rail/order.js";
import { MIN_VISIBLE_WIDTH_KM } from "../settings.js";
import { fillOpacity, litShareOf } from "./style.js";

export interface ZoneVisualState {
  readonly hatched: boolean;
  /** null when hatched: a hatched zone carries no Level. */
  readonly level: ZoneResult["level"] | null;
  /** null when hatched or confirmed: no fill. */
  readonly litOpacity: number | null;
}

/** From the real-time ZoneResult of the selected Bin only. Never from hindsight. */
export function zoneVisualState(result: ZoneResult | undefined): ZoneVisualState {
  if (result === undefined || isHatched(result)) {
    return { hatched: true, level: null, litOpacity: null };
  }
  const litOpacity = fillOpacity(result.level, litShareOf(result.fusedDarkShare.value));
  return { hatched: false, level: result.level, litOpacity };
}

export interface FeatureStateMap {
  setFeatureState(feature: { source: string; id: string }, state: Record<string, unknown>): void;
}

/**
 * Writes the state of covered zones with setFeatureState and nothing else.
 * A zone absent from `states` is bare land and is never touched.
 */
export function applyZoneStates(
  map: FeatureStateMap,
  states: Readonly<Record<string, ZoneVisualState>>,
): void {
  for (const [zone, s] of Object.entries(states)) {
    map.setFeatureState(
      { source: "countries", id: zone },
      {
        covered: true,
        hatched: s.hatched,
        level: s.level ?? "",
        // Feature state cannot hold null reliably, so 0 stands for "no fill"; the layer
        // also checks hatched and level, so a zero is never read as a lit zone.
        litOpacity: s.litOpacity ?? 0,
      },
    );
  }
}

export const GLOBE_MIN_WIDTH_PX = 900;
export const GLOBE_MAX_SPAN_DEG = 150;

/** The library's own globe from 900 px wide, flat below. Flat too when the zones span more degrees
 * of longitude than one face of a globe can show. No capability probe. */
export function projectionFor(width: number, spanDeg = 0): "globe" | "mercator" {
  return width >= GLOBE_MIN_WIDTH_PX && spanDeg <= GLOBE_MAX_SPAN_DEG ? "globe" : "mercator";
}

const EQUATOR_KM = 40075.016686;
const TILE_PX = 512;

/** Visible width in km at the equator for a Web Mercator map: width x C / (512 x 2^zoom). */
export function visibleWidthKm(widthPx: number, zoom: number): number {
  return (widthPx * EQUATOR_KM) / (TILE_PX * 2 ** zoom);
}

/**
 * Largest zoom with a visible width of at least MIN_VISIBLE_WIDTH_KM on a 1440 px window:
 * 2^z <= 1440 x 40075.0167 / (512 x 3000) = 37.57, so z <= log2(37.57) = 5.23.
 * Rounded down to one decimal: 5.2 (visible width about 3,270 km).
 */
export const MAX_ZOOM =
  Math.floor(Math.log2((1440 * EQUATOR_KM) / (TILE_PX * MIN_VISIBLE_WIDTH_KM)) * 10) / 10;
