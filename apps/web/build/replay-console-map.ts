import type { CountryCollection, CountryFeature } from "../src/map/countries.ts";

export type Coordinate = readonly [number, number];
type Ring = readonly Coordinate[];
type Bounds = readonly [number, number, number, number];
export type Project = (point: Coordinate) => Coordinate;

const WIDTH = 760;
const HEIGHT = 480;
const mercator = (latitude: number): number =>
  (Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, latitude)) * Math.PI) / 360)) *
    180) /
  Math.PI;
const rounded = (value: number): number => Math.round(value * 10) / 10;
const empty: Bounds = [Infinity, Infinity, -Infinity, -Infinity];

function bounds(points: readonly Coordinate[]): Bounds {
  return points.reduce<Bounds>(
    ([w, s, e, n], [x, y]) => [Math.min(w, x), Math.min(s, y), Math.max(e, x), Math.max(n, y)],
    empty,
  );
}

function rings({ type, coordinates }: CountryFeature["geometry"]): readonly Ring[] {
  if (type === "Polygon") return coordinates as readonly Ring[];
  if (type === "MultiPolygon") return (coordinates as readonly (readonly Ring[])[]).flat();
  return [];
}

function area(ring: Ring): number {
  return Math.abs(
    ring.reduce((total, [x, y], i) => {
      const [a, b] = ring[(i + 1) % ring.length]!;
      return total + x * b - a * y;
    }, 0),
  );
}

const largest = (feature: CountryFeature): Ring =>
  rings(feature.geometry).reduce<Ring>((best, ring) => (area(ring) > area(best) ? ring : best), []);

function transform(
  points: readonly Coordinate[],
  iberia: boolean,
): { project: Project; degreeScale: number } {
  const [west, south, east, north] = bounds(
    points.length > 0
      ? points
      : [
          [-160, -65],
          [160, 70],
        ],
  );
  const distanceX = iberia
    ? 40
    : Math.min(
        610 / Math.max(0.6, east - west),
        386 / Math.max(0.6, mercator(north) - mercator(south)),
      );
  const midX = iberia ? -4.45 : (west + east) / 2;
  const midY = iberia ? mercator(40.07) : (mercator(south) + mercator(north)) / 2;
  return {
    project: ([x, y]) => [
      rounded(WIDTH / 2 + (x - midX) * distanceX),
      rounded(HEIGHT / 2 + (midY - mercator(y)) * distanceX),
    ],
    degreeScale: distanceX,
  };
}

function pathRing(ring: Ring, project: Project): string {
  const projected = ring.map(project);
  const [left, top, right, bottom] = bounds(projected);
  if (right < -300 || left > 1060 || bottom < -230 || top > 710) return "";
  const first = projected[0];
  if (!first) return "";
  const points = [first];
  for (const point of projected.slice(1)) {
    const [x, y] = points.at(-1)!;
    if (Math.hypot(point[0] - x, point[1] - y) >= 0.6) points.push(point);
  }
  return points.length > 2 ? "M" + points.map((point) => point.join(",")).join("L") + "Z" : "";
}

function countryPath(feature: CountryFeature, project: Project): string {
  return rings(feature.geometry)
    .map((ring) => pathRing(ring, project))
    .join("");
}

const IBERIA_CITIES = [
  ["Vigo", -8.72, 42.24],
  ["Oporto", -8.61, 41.15],
  ["Lisboa", -9.14, 38.72],
  ["Valladolid", -4.72, 41.65],
  ["Madrid", -3.7, 40.41],
  ["Bilbao", -2.94, 43.26],
  ["Zaragoza", -0.88, 41.65],
  ["Barcelona", 2.17, 41.38],
  ["Valencia", -0.38, 39.47],
  ["Sevilla", -5.99, 37.39],
  ["Málaga", -4.42, 36.72],
  ["Palma", 2.65, 39.57],
] as const;
const CITY_EN: Readonly<Record<string, string>> = {
  Lisboa: "Lisbon",
  Oporto: "Porto",
  Sevilla: "Seville",
};
const IBERIA_LABELS: Readonly<Record<string, Coordinate>> = {
  ES: [-4.5, 41.15],
  PT: [-8.65, 39.6],
};

export function consoleMap(
  world: CountryCollection,
  zones: readonly string[],
  positions: readonly Coordinate[],
  iberia = false,
  districts: readonly CountryFeature[] = [],
) {
  const active = world.features.filter((feature) => zones.includes(feature.properties.iso2));
  const outlines = active.flatMap(largest);
  const { project, degreeScale } = transform(outlines.length > 0 ? outlines : positions, iberia);
  const land = world.features
    .filter((feature) => !zones.includes(feature.properties.iso2))
    .map((feature) => countryPath(feature, project))
    .filter(Boolean)
    .map((path) => '<path d="' + path + '"/>')
    .join("");
  const boundaries = active
    .map((feature) => {
      const code = feature.properties.iso2;
      if (!/^[A-Z]{2}$/.test(code)) return "";
      return (
        '<path class="country-outline" data-zone="' +
        code +
        '" d="' +
        countryPath(feature, project) +
        '"/>'
      );
    })
    .join("");
  const districtPaths = districts
    .map((feature) => countryPath(feature, project))
    .filter(Boolean)
    .map((path) => '<path class="district" d="' + path + '"/>')
    .join("");
  const labels = active
    .map((feature) => {
      const code = feature.properties.iso2;
      if (!/^[A-Z]{2}$/.test(code)) return "";
      const [w, s, e, n] = bounds(largest(feature));
      const [x, y] = project(
        IBERIA_LABELS[code] && iberia ? IBERIA_LABELS[code] : [(w + e) / 2, (s + n) / 2],
      );
      return (
        '<text class="region-name" x="' +
        x +
        '" y="' +
        y +
        '" data-zone-name="' +
        code +
        '"></text>'
      );
    })
    .join("");
  const cities = iberia
    ? IBERIA_CITIES.map(([name, lon, lat]) => {
        const [x, y] = project([lon, lat]);
        const translation = CITY_EN[name] ? ' data-en="' + CITY_EN[name] + '"' : "";
        return (
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="1.8"/><text x="' +
          (x + 5) +
          '" y="' +
          (y + 3) +
          '"' +
          translation +
          ">" +
          name +
          "</text>"
        );
      }).join("")
    : "";
  const divisions = Math.max(1, Math.round(80 / degreeScale));
  const grid: string[] = [];
  for (let lon = Math.ceil(-180 / divisions) * divisions; lon <= 180; lon += divisions) {
    const [x] = project([lon, 0]);
    if (x >= -320 && x <= 1080) grid.push('<path d="M' + x + ' -250V730"/>');
  }
  for (let lat = Math.ceil(-84 / divisions) * divisions; lat <= 84; lat += divisions) {
    const [, y] = project([0, lat]);
    if (y >= -250 && y <= 730) grid.push('<path d="M-360 ' + y + 'H1120"/>');
  }
  return { project, land, boundaries, districtPaths, labels, cities, grid: grid.join("") };
}
