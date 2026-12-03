// Test support: a fake map that records what the observatory asks of it. No WebGL.
import type { CanvasFactory, HatchImage } from "./hatch.js";
import type { CountryCollection } from "./countries.js";
import type { MapHandler, MapLike } from "./map-types.js";

export interface FakeMap extends MapLike {
  readonly states: { id: string; state: Record<string, unknown> }[];
  readonly images: string[];
  readonly fits: { bounds: unknown; options: unknown }[];
  readonly projections: string[];
  readonly layout: { layer: string; value: unknown }[];
  readonly data: unknown[];
  readonly removed: { value: boolean };
  fire(type: string, layer?: string, event?: Parameters<MapHandler>[0]): void;
}

export function fakeMap(): FakeMap {
  const handlers = new Map<string, MapHandler[]>();
  const states: FakeMap["states"] = [];
  const data: unknown[] = [];
  const removed = { value: false };
  const key = (type: string, layer?: string): string => `${type}|${layer ?? ""}`;
  const on = (type: string, a: string | MapHandler, b?: MapHandler): void => {
    const [layer, fn] = typeof a === "string" ? [a, b as MapHandler] : [undefined, a];
    handlers.set(key(type, layer), [...(handlers.get(key(type, layer)) ?? []), fn]);
  };
  return {
    states,
    images: [],
    fits: [],
    projections: [],
    layout: [],
    data,
    removed,
    setFeatureState: (f, state) => void states.push({ id: f.id, state }),
    addImage(id) {
      this.images.push(id);
    },
    hasImage(id) {
      return this.images.includes(id);
    },
    fitBounds(bounds, options) {
      this.fits.push({ bounds, options });
    },
    setProjection(spec) {
      this.projections.push(spec.type);
    },
    project: ([lng, lat]) => ({ x: lng * 10, y: lat * 10 }),
    on: on as MapLike["on"],
    off: (type, fn) => {
      const k = key(type);
      handlers.set(
        k,
        (handlers.get(k) ?? []).filter((h) => h !== fn),
      );
    },
    getSource: () => ({ setData: (d) => void data.push(d) }),
    setLayoutProperty(layer, _name, value) {
      this.layout.push({ layer, value });
    },
    remove: () => void (removed.value = true),
    fire: (type, layer, event = {}) =>
      (handlers.get(key(type, layer)) ?? []).forEach((h) => h(event)),
  };
}

export const fakeCanvas: CanvasFactory = (width, height) => {
  let stored: HatchImage = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  return {
    getContext: () => ({
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (image) => void (stored = image),
      getImageData: () => stored,
    }),
  };
};

const square = (x: number, y: number): unknown => ({
  type: "Polygon",
  coordinates: [
    [
      [x, y],
      [x + 4, y],
      [x + 4, y + 4],
      [x, y + 4],
      [x, y],
    ],
  ],
});

/** ES, PT and FR have shapes; IT is bare land in the test bundle; XZ has no shape. */
export const FAKE_COUNTRIES: CountryCollection = {
  type: "FeatureCollection",
  features: [
    { properties: { iso2: "ES", name: "Spain" }, geometry: square(-8, 36) },
    { properties: { iso2: "PT", name: "Portugal" }, geometry: square(-10, 37) },
    { properties: { iso2: "FR", name: "France" }, geometry: square(-1, 43) },
    { properties: { iso2: "IT", name: "Italy" }, geometry: square(8, 40) },
  ],
} as CountryCollection;
