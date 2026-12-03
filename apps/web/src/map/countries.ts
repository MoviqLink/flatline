// The country shapes: same-origin fetch, and the anchor of each zone name.
export interface CountryFeature {
  readonly properties: { readonly iso2: string; readonly name: string };
  readonly geometry: { readonly type: string; readonly coordinates: unknown };
}
export interface CountryCollection {
  readonly type: "FeatureCollection";
  readonly features: readonly CountryFeature[];
}
export interface ZoneAnchor {
  readonly zone: string;
  readonly name: string;
  readonly lng: number;
  readonly lat: number;
}

/** Relative URL, so the request always goes to the page's own origin. */
export const COUNTRIES_URL = "/countries.geo.json";

export type FetchLike = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export async function fetchCountries(fetchImpl: FetchLike): Promise<CountryCollection> {
  const response = await fetchImpl(COUNTRIES_URL);
  if (!response.ok) throw new Error("Country shapes could not be read");
  const body = (await response.json()) as CountryCollection;
  if (!Array.isArray(body.features)) throw new Error("Country shapes are not valid");
  return body;
}

/** The codes the shapes file holds. Pure, so the main chunk can use it without maplibre. */
export function shapeCodesOf(countries: CountryCollection): ReadonlySet<string> {
  return new Set(countries.features.map((f) => f.properties.iso2));
}

type Ring = readonly (readonly number[])[];

function boxOf(ring: Ring): { w: number; e: number; s: number; n: number } {
  let w = Infinity,
    e = -Infinity,
    s = Infinity,
    n = -Infinity;
  for (const p of ring) {
    const [x, y] = p as [number, number];
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  return { w, e, s, n };
}

/** Bounding box of the largest outer ring: the mainland, not far islands. */
export function mainBoxOf(
  feature: CountryFeature,
): { w: number; e: number; s: number; n: number } | null {
  const g = feature.geometry;
  const polygons = (
    g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []
  ) as Ring[][];
  let best: ReturnType<typeof boxOf> | null = null;
  let area = -1;
  for (const polygon of polygons) {
    const outer = polygon[0];
    if (outer === undefined || outer.length === 0) continue;
    const box = boxOf(outer);
    const a = (box.e - box.w) * (box.n - box.s);
    if (a > area) {
      area = a;
      best = box;
    }
  }
  return best;
}

/** Centre of the main bounding box. Enough for a label. */
export function anchorOf(feature: CountryFeature): { lng: number; lat: number } | null {
  const best = mainBoxOf(feature);
  return best === null ? null : { lng: (best.w + best.e) / 2, lat: (best.s + best.n) / 2 };
}

/** One anchor per covered zone that has a shape. A zone with no shape has none. */
export function anchorsFor(countries: CountryCollection, covered: readonly string[]): ZoneAnchor[] {
  const wanted = new Set(covered);
  const out: ZoneAnchor[] = [];
  for (const f of countries.features) {
    if (!wanted.has(f.properties.iso2)) continue;
    const at = anchorOf(f);
    if (at !== null) out.push({ zone: f.properties.iso2, name: f.properties.name, ...at });
  }
  return out;
}
