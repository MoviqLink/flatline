import { parseDemand } from "@flatline/adapters";
import type { SourceResult } from "./http.ts";
import type { Point, PowerSeries } from "./power-comparison.ts";
import { figures, LOAD, powerCadence, publicPowerFeeds } from "./public-power.ts";
import { isGeneration } from "./to-state-generation.ts";
import { ENERGY_HISTORY_SECONDS as CUTOFF } from "./electricity-window.ts";

const CADENCES = [300, 900, 1800, 3600];
const credits: Readonly<Record<string, readonly [string, string]>> = {
  "energy-charts": ["Fraunhofer ISE · Energy-Charts", "https://api.energy-charts.info/"],
  elexon: ["Elexon · Great Britain", "https://bmrs.elexon.co.uk/"],
  rte: ["RTE · éCO₂mix", "https://odre.opendatasoft.com/explore/dataset/eco2mix-national-tr/"],
};

function completeGeneration(series: readonly [string, Map<number, number>][]): Point[] {
  const sums = new Map<number, { count: number; total: number }>();
  for (const [, values] of series) {
    for (const [at, mw] of values) {
      const row = sums.get(at) ?? { count: 0, total: 0 };
      row.count++;
      row.total += Math.max(0, mw);
      sums.set(at, row);
    }
  }
  return [...sums].flatMap(([at, row]): Point[] =>
    row.count === series.length ? [[at, row.total]] : [],
  );
}

export function nationalPower(
  country: string,
  results: readonly SourceResult[],
  now: number,
): PowerSeries[] {
  const feeds = publicPowerFeeds(country, results).flatMap(({ id, body }): PowerSeries[] => {
    const credit = credits[id];
    const intervalSeconds = id === "elexon" ? 300 : id === "rte" ? 900 : powerCadence(body);
    if (!credit || intervalSeconds === null || !CADENCES.includes(intervalSeconds)) return [];
    const start = now - CUTOFF;
    const end = now - intervalSeconds;
    return [
      {
        country,
        id,
        label: credit[0],
        url: credit[1],
        intervalSeconds,
        demand: [...(figures(body, country, start, end, (name) => LOAD.test(name))[0]?.[1] ?? [])],
        generation: completeGeneration(figures(body, country, start, end, isGeneration)),
      },
    ];
  });
  const ree = results.find((r) => r.answered && r.id === "ree");
  if (country === "ES" && ree) {
    const data = parseDemand(Object.values(ree.files)[0], country);
    if (data.ok) {
      const actual = data.witness.series.find((v) => v.signal === "real");
      if (actual?.kind === "irregular") {
        feeds.push({
          country,
          id: "ree",
          label: "Red Eléctrica",
          url: "https://www.ree.es/",
          intervalSeconds: 300,
          generation: [],
          demand: actual.points.flatMap(({ t, value }): Point[] =>
            value !== null && t + 300 <= now ? [[t, value]] : [],
          ),
        });
      }
    }
  }
  return feeds;
}
