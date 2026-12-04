// The areas where internet probes dropped during the window of the live reading: one ring per
// area, at the centre of the area and never at a device, bigger with more drops.
export interface DropArea {
  readonly lat: number;
  readonly lon: number;
  readonly drops: number;
}

export const DROP_SOURCE = "drop-areas";
export const DROP_LAYER = "drop-areas";
export const DROPS_LEGEND =
  "Rings: areas where probes dropped in the last eight hours. A bigger ring, more drops.";

/** One point per area given. Nothing is aggregated and nothing identifies a device. */
export function dropCollection(areas: readonly DropArea[] = []) {
  return {
    type: "FeatureCollection" as const,
    features: areas.map((a) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [a.lon, a.lat] },
      properties: { drops: a.drops },
    })),
  };
}
