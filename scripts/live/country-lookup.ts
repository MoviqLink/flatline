import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";

type Point = readonly [number, number];
type Ring = readonly number[][];
type Country = {
  code: string;
  polygons: { rings: Ring[]; box: readonly [number, number, number, number] }[];
};

const read = (file: string | URL): unknown => JSON.parse(readFileSync(file, "utf8")) as unknown;

export function countryAreas(allowed: readonly string[]): Country[] {
  const require = createRequire(import.meta.url);
  const w = read(require.resolve("world-atlas/countries-50m.json")) as Topology;
  const ids = read(
    new URL("../../apps/web/build/iso-numeric-to-alpha2.json", import.meta.url),
  ) as Record<string, string>;
  const admin = w.objects["countries"] as GeometryCollection;
  return feature(w, admin).features.flatMap(({ id, geometry }) => {
    const code = ids[String(id)];
    if (code === undefined || !allowed.includes(code)) return [];
    const polygons =
      geometry.type === "Polygon"
        ? [geometry.coordinates]
        : geometry.type === "MultiPolygon"
          ? geometry.coordinates
          : [];
    return [
      {
        code,
        polygons: polygons.flatMap((rings) => {
          const first = rings[0];
          if (first === undefined || first.length < 4) return [];
          const x = first.map((p) => p[0] as number);
          const y = first.map((p) => p[1] as number);
          return [
            {
              rings,
              box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] as const,
            },
          ];
        }),
      },
    ];
  });
}

function inside(ring: Ring, [x, y]: Point): boolean {
  let yes = false;
  for (let i = 1; i < ring.length; i++) {
    const [xa, ya] = ring[i - 1] as number[];
    const [xb, yb] = ring[i] as number[];
    if (xa === undefined || ya === undefined || xb === undefined || yb === undefined) continue;
    if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) yes = !yes;
  }
  return yes;
}

export function countryLookup(zones: readonly string[]): (point: Point) => string | null {
  const areas = countryAreas(zones);
  return ([x, y]) => {
    const matching = areas.filter(({ polygons }) =>
      polygons.some(({ rings, box }) => {
        const [west, south, east, north] = box;
        if (x < west || x > east || y < south || y > north) return false;
        const [outer, ...holes] = rings;
        return (
          outer !== undefined && inside(outer, [x, y]) && holes.every((r) => !inside(r, [x, y]))
        );
      }),
    );
    return matching.length === 1 ? (matching[0]?.code ?? null) : null;
  };
}

/** Four-character Maidenhead locators are 2 degrees wide and 1 degree high. */
export function locatorCountry(
  text: string,
  find: ReturnType<typeof countryLookup>,
): string | null {
  const locator = text.toUpperCase();
  if (!/^[A-R]{2}\d{2}$/.test(locator)) return null;
  const x = -180 + 20 * (locator.charCodeAt(0) - 65) + 2 * Number(locator[2]);
  const y = -90 + 10 * (locator.charCodeAt(1) - 65) + Number(locator[3]);
  const zone = find([x + 1, y + 0.5]);
  if (zone === null) return null;
  return (
    [
      [x, y],
      [x, y + 1],
      [x + 2, y],
      [x + 2, y + 1],
    ] as const
  ).every((p) => find(p) === zone)
    ? zone
    : null;
}
