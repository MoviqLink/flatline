// The part of a maplibre-gl Map that the observatory uses. The real Map satisfies it; tests
// pass a fake, because WebGL does not exist in jsdom.
import type { HatchImage } from "./hatch.js";

export type MapHandler = (event: {
  features?: { properties?: Record<string, unknown> | null }[];
}) => void;

export interface MapLike {
  setFeatureState(feature: { source: string; id: string }, state: Record<string, unknown>): void;
  addImage(id: string, image: HatchImage): void;
  setProjection(spec: { type: "globe" | "mercator" }): void;
  project(lngLat: [number, number]): { x: number; y: number };
  on(type: string, handler: MapHandler): void;
  on(type: string, layer: string, handler: MapHandler): void;
  off?(type: string, handler: MapHandler): void;
  getSource(id: string): { setData(data: unknown): void } | undefined;
  setLayoutProperty(layer: string, name: string, value: unknown): void;
  remove?(): void;
}

export interface MapOptions {
  readonly container: HTMLElement;
  readonly style: unknown;
  readonly maxZoom: number;
}

/** Makes the map. The default loads maplibre-gl on demand; tests inject their own. */
export type MapFactory = (options: MapOptions) => Promise<MapLike>;

export const defaultMapFactory: MapFactory = async (options) => {
  const maplibre = await import("maplibre-gl");
  return new maplibre.Map({
    container: options.container,
    style: options.style as never,
    maxZoom: options.maxZoom,
    attributionControl: false,
    center: [0, 20],
    zoom: 1.2,
  }) as unknown as MapLike;
};
