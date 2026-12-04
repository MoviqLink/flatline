import encoded from "./home-mesh-shapes.json?raw";

const outlines: readonly { country: string; rings: readonly (readonly Point[])[] }[] =
  JSON.parse(encoded);

export const WIDTH = 680;
export const HEIGHT = 440;
export type Point = readonly [number, number];
export const project = (lon: number, lat: number): Point => [
  WIDTH / 2 + (lon + 3.2) * 40,
  HEIGHT / 2 - (lat - 40.05) * 49,
];

// Public city coordinates frame a simulated example. These points are not an inventory.
const cities = [
  ["Vigo", -8.72, 42.24],
  ["Porto", -8.61, 41.15],
  ["Coimbra", -8.41, 40.2],
  ["Lisboa", -9.14, 38.72],
  ["Faro", -7.93, 37.02],
  ["Oviedo", -5.85, 43.36],
  ["León", -5.57, 42.6],
  ["Valladolid", -4.72, 41.66],
  ["Salamanca", -5.66, 40.97],
  ["Madrid", -3.7, 40.42],
  ["Bilbao", -2.94, 43.26],
  ["Pamplona", -1.65, 42.82],
  ["Zaragoza", -0.88, 41.65],
  ["Barcelona", 2.17, 41.39],
  ["Lleida", 0.62, 41.62],
  ["Tarragona", 1.24, 41.12],
  ["Teruel", -1.11, 40.34],
  ["Castelló", -0.05, 39.99],
  ["València", -0.38, 39.47],
  ["Albacete", -1.86, 38.99],
  ["Murcia", -1.13, 37.99],
  ["Granada", -3.6, 37.18],
  ["Sevilla", -5.98, 37.39],
  ["Badajoz", -6.97, 38.88],
] as const;

export const plotNodes = cities.map(([name, longitude, latitude]) => ({
  name,
  position: project(longitude, latitude),
}));
export const brokenNodes = [13, 14, 15, 16, 17, 18] as const;
export const stillSilent = [15, 17] as const;
export const cityLabels = [
  { node: 3, x: -13, y: 18, align: "right" },
  { node: 9, x: -10, y: -12, align: "right" },
  { node: 13, x: 8, y: -11, align: "left" },
  { node: 18, x: 11, y: 14, align: "left" },
] as const;

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export const links = Array.from(
  new Map(
    plotNodes.flatMap(({ position }, index) =>
      plotNodes
        .map((to, other) => ({ other, size: distance(position, to.position) }))
        .filter(({ other, size }) => other !== index && size < 124)
        .sort((a, b) => a.size - b.size)
        .slice(0, 3)
        .map(({ other }) => {
          const first = Math.min(index, other);
          const second = Math.max(index, other);
          return [first + "/" + second, [first, second] as const] as const;
        }),
    ),
  ).values(),
);

export const coastlines = outlines.map(({ country, rings }) => ({
  active: country === "ES" || country === "PT",
  rings: rings.map((ring) => ring.map(([lon, lat]) => project(lon, lat))),
}));
