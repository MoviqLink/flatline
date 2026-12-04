// The zones of the live reading as the map draws them. Pure; maplibre-gl is not imported.
import type { StateLevel } from "@flatline/catalog-types";
import type { DropArea } from "./drop-areas.js";
import { fillOpacity, litShareOf } from "./style.js";
import type { ZoneVisualState } from "./zone-state.js";

export interface LiveMapZone {
  readonly code: string;
  readonly name: string;
  readonly state: ZoneVisualState;
  /** Label rank: confirmed 2, watch 1, other 0. */
  readonly rank: number;
}

export interface LiveMapProps {
  readonly zones: readonly LiveMapZone[];
  /** Areas where probes dropped during the window; drawn as rings over the zones. */
  readonly drops?: readonly DropArea[];
  readonly onSelect?: (zone: string) => void;
}

/** A stale reading and a zone with no reading are hatched: never drawn as a current level. */
export function liveVisual(
  level: StateLevel,
  darkShare: number | null,
  stale: boolean,
): ZoneVisualState {
  if (stale || level === "no_reading") return { hatched: true, level: null, litOpacity: null };
  return {
    hatched: false,
    level,
    litOpacity: fillOpacity(level, litShareOf(darkShare ?? 0)),
  };
}

export const rankOf = (level: StateLevel, stale: boolean): number =>
  stale ? 0 : level === "confirmed" ? 2 : level === "watch" ? 1 : 0;
