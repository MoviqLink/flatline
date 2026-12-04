import { strict as assert } from "node:assert";
import { Buffer } from "node:buffer";
import console from "node:console";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const [file, classes, sidecar, target] = process.argv.slice(2);
if (!file || !classes || !sidecar || !target)
  throw new Error(
    "Usage: node apps/web/build/atlas-streets.mjs STREET_NAMES.geojson STREETS.geojson META.json OUTPUT.json",
  );
const require = createRequire(pathToFileURL(resolve("package.json")));
const maplibre = createRequire(require.resolve("maplibre-gl/package.json"));
const { GeoJSONVT } = await import(maplibre.resolve("@maplibre/geojson-vt"));
const { PbfWriter } = await import(maplibre.resolve("pbf"));
const { VectorTile } = await import(maplibre.resolve("@mapbox/vector-tile"));
const { PbfReader } = await import(maplibre.resolve("pbf"));

const zoom = 14;
const extent = 4096;
const zigzag = (n) => (n << 1) ^ (n >> 31);

function writeLine({ g, nameId }, pbf) {
  const commands = [];
  let x = 0;
  let y = 0;
  for (const line of g) {
    if (line.length < 2) continue;
    for (const [i, [nx, ny]] of line.entries()) {
      if (i === 0) commands.push(9);
      if (i === 1) commands.push(((line.length - 1) << 3) | 2);
      commands.push(zigzag(nx - x), zigzag(ny - y));
      x = nx;
      y = ny;
    }
  }
  pbf.writePackedVarint(2, [0, nameId]);
  pbf.writeVarintField(3, 2);
  pbf.writePackedVarint(4, commands);
}

function writeLayer(features, pbf) {
  const indexes = new Map();
  pbf.writeStringField(1, "streets");
  pbf.writeVarintField(15, 2);
  for (const { tags, geometry: g } of features) {
    const name = tags.name;
    if (!indexes.has(name)) indexes.set(name, indexes.size);
    pbf.writeMessage(2, writeLine, { g, nameId: indexes.get(name) });
  }
  pbf.writeStringField(3, "name");
  for (const name of indexes.keys())
    pbf.writeMessage(4, (value, writer) => writer.writeStringField(1, value), name);
  pbf.writeVarintField(5, extent);
}

const original = readFileSync(file);
const parsed = JSON.parse(original.toString("utf8"));
const { generatedAt, bbox } = JSON.parse(readFileSync(sidecar, "utf8"));
assert(Number.isFinite(Date.parse(generatedAt)));
assert.equal(parsed.type, "FeatureCollection");
const classified = readFileSync(classes);
const byMode = new Map();
for (const { properties } of JSON.parse(classified.toString("utf8")).features) {
  const name = properties.name?.trim();
  if (!name) continue;
  const modes = byMode.get(name) ?? new Set();
  modes.add(properties.mode);
  byMode.set(name, modes);
}
const features = parsed.features
  .filter(({ properties }) => {
    const modes = byMode.get(properties.name?.trim());
    return modes?.size === 1 && modes.has("bus");
  })
  .map(({ properties, geometry }) => {
    assert.equal(geometry.type, "LineString");
    const name = properties.name?.trim();
    assert(name);
    return { type: "Feature", properties: { name }, geometry };
  });
const index = new GeoJSONVT(
  { type: "FeatureCollection", features },
  {
    maxZoom: zoom,
    indexMaxZoom: zoom,
    indexMaxPoints: 0,
    extent,
    buffer: 64,
    tolerance: 1,
  },
);
const tiles = {};
const grid = 2 ** zoom;
const east = (lon) => Math.floor(((lon + 180) * grid) / 360);
const south = (lat) =>
  Math.floor((grid * (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI)) / 2);
const [minLon, minLat, maxLon, maxLat] = bbox;
const indices = Array.from(
  { length: east(maxLon) - east(minLon) + 1 },
  (_, x) => east(minLon) + x,
).flatMap((x) =>
  Array.from({ length: south(minLat) - south(maxLat) + 1 }, (_, y) => [x, south(maxLat) + y]),
);
for (const [x, y] of indices) {
  const z = zoom;
  const lines = index.getTile(z, x, y)?.features.filter(({ type }) => type === 2);
  if (!lines?.length) continue;
  const writer = new PbfWriter();
  writer.writeMessage(3, writeLayer, lines);
  const bytes = writer.finish();
  const tile = new VectorTile(new PbfReader(bytes)).layers.streets;
  assert.equal(tile.length, lines.length);
  assert.equal(tile.feature(0).properties.name, lines[0].tags.name);
  assert(tile.feature(0).loadGeometry().length > 0);
  tiles[`${x}/${y}`] = Buffer.from(bytes).toString("base64");
}
const collection = {
  schemaVersion: 1,
  zoom,
  bounds: bbox,
  builtAt: generatedAt,
  source: "OpenStreetMap contributors via Barcelona Bus Map",
  dataLicense: "ODbL 1.0",
  sha256: createHash("sha256").update(original).digest("hex"),
  classificationSha256: createHash("sha256").update(classified).digest("hex"),
  tiles,
};
writeFileSync(target, JSON.stringify(collection) + "\n");
console.log(
  `${Object.keys(tiles).length} street tiles, ${features.length} lines, input edition ${generatedAt}`,
);
