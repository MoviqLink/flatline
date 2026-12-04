// The part of a maplibre-gl Map that the observatory uses. The real Map satisfies it; tests
// pass a fake, because WebGL does not exist in jsdom.
import type { CanvasFactory, HatchImage } from "./hatch.js";
import type { FetchLike } from "./countries.js";
import type { PublicAirport } from "./public-airports.js";
import type { LiveMapProps } from "./live-zones.js";

/** Test seams. The lazy chunk is rendered with no props and uses the defaults. */
export interface MapProps {
  readonly mapFactory?: MapFactory;
  readonly fetchImpl?: FetchLike;
  readonly canvasFactory?: CanvasFactory;
  readonly replayHeat?: boolean;
  readonly publicSites?: readonly PublicAirport[];
  /** The live reading, drawn without a bundle: zones, their states and a click handler. */
  readonly live?: LiveMapProps;
}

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
  hasImage(id: string): boolean;
  fitBounds(
    bounds: readonly [readonly [number, number], readonly [number, number]],
    options: { padding: number | FitPadding; maxZoom: number; duration: number },
  ): void;
  remove?(): void;
}

export interface FitPadding {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface MapOptions {
  readonly container: HTMLElement;
  readonly style: unknown;
  readonly maxZoom: number;
}

/** Makes the map. The default loads maplibre-gl on demand; tests inject their own. */
export type MapFactory = (options: MapOptions) => Promise<MapLike>;

export const defaultMapFactory: MapFactory = async (options) => {
  // After bundling, the worker file is not where the library looks for it: the bundler gives its address.
  const [maplibre, worker] = await Promise.all([
    import("maplibre-gl"),
    import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"),
  ]);
  maplibre.setWorkerUrl(worker.default);
  return new maplibre.Map({
    container: options.container,
    style: options.style as never,
    maxZoom: options.maxZoom,
    attributionControl: false,
    center: [0, 20],
    zoom: 1.2,
  }) as unknown as MapLike;
};
