// Build step of apps/web: converts world-atlas country shapes (TopoJSON, Natural Earth)
// into one static GeoJSON file keyed by ISO 3166-1 alpha-2.
// Run with `node build/countries.ts` from apps/web. Output is generated, never hand-edited:
//   .cache/generated/countries.geo.json       the shapes
//   .cache/generated/countries.geo.meta.json  the header: script and inputs
// The folder is covered by the root ignore files, so the output is never linted or committed.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";

export const GENERATED_DIR = ".cache/generated";
export const MAX_BYTES = 400 * 1024;
export const SCRIPT_NAME = "apps/web/build/countries.ts";
export const LOOKUP_FILE = "apps/web/build/iso-numeric-to-alpha2.json";
export const TOPOLOGY_FILE = "world-atlas/countries-110m.json";

type Position = number[];
type Ring = Position[];
export type CountryGeometry =
  { type: "Polygon"; coordinates: Ring[] } | { type: "MultiPolygon"; coordinates: Ring[][] };
export interface CountryFeature {
  type: "Feature";
  properties: { iso2: string; name: string };
  geometry: CountryGeometry;
}
export interface CountryCollection {
  type: "FeatureCollection";
  features: CountryFeature[];
}
export type Lookup = Record<string, string>;

/**
 * A ring that crosses the antimeridian jumps from +180 to -180 and back, which draws a band across
 * the map. With an even number of jumps (2 or more) every negative longitude gets 360 added. A ring
 * with one jump goes round a pole and is left as it is.
 */
export function unwrapRing(ring: Ring): Ring {
  let jumps = 0;
  for (let i = 1; i < ring.length; i++) {
    if (Math.abs((ring[i]?.[0] ?? 0) - (ring[i - 1]?.[0] ?? 0)) > 180) jumps++;
  }
  if (jumps < 2 || jumps % 2 === 1) return ring;
  return ring.map((p) => [(p[0] ?? 0) < 0 ? (p[0] ?? 0) + 360 : (p[0] ?? 0), ...p.slice(1)]);
}

function unwrapGeometry(g: CountryGeometry): CountryGeometry {
  return g.type === "Polygon"
    ? { type: "Polygon", coordinates: g.coordinates.map(unwrapRing) }
    : { type: "MultiPolygon", coordinates: g.coordinates.map((p) => p.map(unwrapRing)) };
}

/** Round to `decimals`, drop consecutive duplicates, drop rings that cannot enclose area. */
export function roundRing(ring: Ring, decimals: number): Ring | null {
  const k = 10 ** decimals;
  const out: Ring = [];
  for (const p of ring) {
    const q = [Math.round((p[0] ?? 0) * k) / k, Math.round((p[1] ?? 0) * k) / k];
    const last = out[out.length - 1];
    if (last === undefined || last[0] !== q[0] || last[1] !== q[1]) out.push(q);
  }
  const first = out[0];
  const end = out[out.length - 1];
  if (first !== undefined && end !== undefined && (first[0] !== end[0] || first[1] !== end[1])) {
    out.push([...first]);
  }
  return out.length >= 4 ? out : null;
}

function roundPolygon(rings: Ring[], decimals: number): Ring[] | null {
  const outer = rings[0] === undefined ? null : roundRing(rings[0], decimals);
  if (outer === null) return null;
  const holes = rings.slice(1).map((r) => roundRing(r, decimals));
  return [outer, ...holes.filter((r): r is Ring => r !== null)];
}

export function roundGeometry(g: CountryGeometry, decimals: number): CountryGeometry | null {
  if (g.type === "Polygon") {
    const c = roundPolygon(g.coordinates, decimals);
    return c === null ? null : { type: "Polygon", coordinates: c };
  }
  const polys = g.coordinates
    .map((p) => roundPolygon(p, decimals))
    .filter((p): p is Ring[] => p !== null);
  return polys.length === 0 ? null : { type: "MultiPolygon", coordinates: polys };
}

/** Convert, re-key by alpha-2 and log+omit shapes without a code. */
export function convert(
  topology: Topology,
  lookup: Lookup,
  log: (line: string) => void = console.log,
): CountryCollection {
  const object = topology.objects["countries"] as GeometryCollection | undefined;
  if (object === undefined) throw new Error("Topology has no 'countries' object");
  const fc = feature(topology, object);
  const features: CountryFeature[] = [];
  const seen = new Set<string>();
  for (const f of fc.features) {
    const name = String((f.properties as { name?: string } | null)?.name ?? "");
    const id = f.id === undefined ? "" : String(f.id);
    const iso2 = Object.hasOwn(lookup, id) ? lookup[id] : undefined;
    const g = f.geometry;
    if (iso2 === undefined || (g.type !== "Polygon" && g.type !== "MultiPolygon")) {
      log(`countries: no alpha-2 code for numeric id "${id}" (${name}); left out`);
      continue;
    }
    if (seen.has(iso2)) {
      log(`countries: duplicate code ${iso2} (${name}); left out`);
      continue;
    }
    seen.add(iso2);
    features.push({
      type: "Feature",
      properties: { iso2, name },
      geometry: unwrapGeometry(g as CountryGeometry),
    });
  }
  return { type: "FeatureCollection", features };
}

export function roundCollection(c: CountryCollection, decimals: number): CountryCollection {
  const features: CountryFeature[] = [];
  for (const f of c.features) {
    const geometry = roundGeometry(f.geometry, decimals);
    if (geometry !== null) features.push({ ...f, geometry });
  }
  return { type: "FeatureCollection", features };
}

/** Finest precision (3, 2, 1, 0 decimals) whose serialised size fits `maxBytes`. */
export function fit(
  c: CountryCollection,
  maxBytes: number = MAX_BYTES,
): { json: string; decimals: number; collection: CountryCollection } {
  for (const decimals of [3, 2, 1, 0]) {
    const collection = roundCollection(c, decimals);
    const json = JSON.stringify(collection);
    if (Buffer.byteLength(json) <= maxBytes) return { json, decimals, collection };
  }
  throw new Error(`countries: no precision fits ${maxBytes} bytes`);
}

export interface Meta {
  generatedBy: string;
  inputs: { topology: string; worldAtlasVersion: string; lookup: string };
  coordinateDecimals: number;
  featureCount: number;
  bytes: number;
  source: string;
}

export function buildMeta(
  worldAtlasVersion: string,
  decimals: number,
  featureCount: number,
  bytes: number,
): Meta {
  return {
    generatedBy: SCRIPT_NAME,
    inputs: { topology: TOPOLOGY_FILE, worldAtlasVersion, lookup: LOOKUP_FILE },
    coordinateDecimals: decimals,
    featureCount,
    bytes,
    source: "Natural Earth via world-atlas (ISC licence). Generated file: do not edit by hand.",
  };
}

export function main(
  webRoot: string = resolve(dirname(fileURLToPath(import.meta.url)), ".."),
): void {
  const require = createRequire(import.meta.url);
  const topology = JSON.parse(readFileSync(require.resolve(TOPOLOGY_FILE), "utf8")) as Topology;
  const version = (
    JSON.parse(readFileSync(require.resolve("world-atlas/package.json"), "utf8")) as {
      version: string;
    }
  ).version;
  const lookup = JSON.parse(
    readFileSync(resolve(webRoot, "build/iso-numeric-to-alpha2.json"), "utf8"),
  ) as Lookup;
  const { json, decimals, collection } = fit(convert(topology, lookup));
  const dir = resolve(webRoot, GENERATED_DIR);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, "countries.geo.json"), json);
  const meta = buildMeta(version, decimals, collection.features.length, Buffer.byteLength(json));
  writeFileSync(resolve(dir, "countries.geo.meta.json"), JSON.stringify(meta, null, 2) + "\n");
  console.log(
    `countries: wrote ${collection.features.length} shapes, ${meta.bytes} bytes, ${decimals} decimals`,
  );
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
