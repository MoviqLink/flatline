import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

type Point = [number, number];
type Polygon = Point[][];
type Geometry =
  { type: "Polygon"; coordinates: Polygon } | { type: "MultiPolygon"; coordinates: Polygon[] };
type NaturalEarth = {
  type: "FeatureCollection";
  crs?: { properties?: { name?: string } };
  features: { geometry: Geometry | null; properties: Record<string, unknown> }[];
};

const source = "Natural Earth 1:10m";
const rounded = (n: number) => Number(n.toFixed(4));
const text = (value: unknown) =>
  typeof value === "string" && value.trim() !== "" && value !== "-99" ? value.trim() : null;

function point(longitude: unknown, latitude: unknown, region: string): Point {
  if (
    typeof longitude !== "number" ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180 ||
    typeof latitude !== "number" ||
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90
  )
    throw new Error(`Invalid coordinate in Natural Earth region ${region}`);
  return [rounded(longitude), rounded(latitude)];
}

function feature(record: NaturalEarth["features"][number]) {
  const { geometry, properties } = record;
  const id = text(properties["adm1_code"]);
  const name = text(properties["name"]);
  const en = text(properties["name_en"]) ?? name;
  const es = text(properties["name_es"]) ?? name;
  if (id === null || en === null || es === null || geometry === null)
    throw new Error("An administrative region is missing its identifier, name or geometry.");
  const iso = text(properties["iso_3166_2"]);
  const short =
    text(properties["postal"]) ?? text(properties["abbrev"]) ?? iso?.split("-").at(-1) ?? id;
  const anchor = point(properties["longitude"], properties["latitude"], id);
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const coordinates = polygons.map((polygon) =>
    polygon.map((ring) => ring.map(([longitude, latitude]) => point(longitude, latitude, id))),
  );
  return {
    type: "Feature" as const,
    id,
    properties: { en, es, short, anchor },
    geometry: { type: "MultiPolygon" as const, coordinates },
  };
}

const [file, output = fileURLToPath(new URL("../public/regions/", import.meta.url))] =
  process.argv.slice(2);
if (file === undefined)
  throw new Error("Usage: node apps/web/build/regions.ts NATURAL_EARTH.geojson [OUTPUT_DIR]");
const input = JSON.parse(readFileSync(file, "utf8")) as NaturalEarth;
if (input.type !== "FeatureCollection" || !Array.isArray(input.features))
  throw new Error("Expected a Natural Earth GeoJSON FeatureCollection.");
const crs = input.crs?.properties?.name;
if (crs !== undefined && !crs.endsWith(":CRS84"))
  throw new Error("Expected Natural Earth coordinates in longitude and latitude (CRS84).");
const zones = JSON.parse(
  readFileSync(new URL("../../../scripts/live/zones.json", import.meta.url), "utf8"),
) as string[];
const byCountry = new Map(zones.map((zone) => [zone, [] as ReturnType<typeof feature>[]]));
const seen = new Set<string>();
for (const record of input.features) {
  const code = text(record.properties["iso_a2"]);
  const country = code === null ? undefined : byCountry.get(code);
  if (country === undefined) continue;
  const region = feature(record);
  if (seen.has(region.id)) throw new Error(`Duplicate administrative identifier ${region.id}`);
  seen.add(region.id);
  country.push(region);
}
for (const [countryCode, features] of byCountry) {
  if (features.length === 0) throw new Error(`Missing administrative regions for ${countryCode}`);
}
mkdirSync(output, { recursive: true });
for (const [countryCode, features] of byCountry) {
  features.sort((a, b) => a.id.localeCompare(b.id));
  const collection = { type: "FeatureCollection", countryCode, source, features };
  writeFileSync(join(output, `${countryCode}.geojson`), JSON.stringify(collection) + "\n");
}
console.log(
  `Wrote ${byCountry.size} country files containing ${seen.size} administrative regions.`,
);
