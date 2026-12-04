// The `generation` of a grid zone: where its electricity came from, by source, at the latest time
// for which the publisher gives figures for nearly all of it. It is read from the `public_power`
// answer the load comes from, so a reading asks for nothing more. Pure.
import type { Fact, GenerationMix } from "@flatline/catalog-types";
import type { SourceResult } from "./http.ts";
import { EXCHANGE, LOAD, figures, publicPowerFeeds } from "./public-power.ts";
export { publicPowerPath } from "./public-power.ts";

/**
 * A time is taken when the sources with a figure at it make up this part of the generation or
 * more, each source weighed by its own latest figure. One row with every source is the usual
 * case; some operators leave a small source without a figure for hours, and it must not hold
 * the others back. A row that lacks a large source is never taken.
 */
export const MIN_COVERAGE = 0.95;

const NOT_GENERATION = /^(load|residual load|renewable share|cross border|import balance)/i;

/**
 * Is this series of a `public_power` answer a source of generation? Demand ("Load", "Residual
 * load"), the renewable shares and the trade across borders (once named "Import Balance") are
 * not. Nor is what a store takes to charge ("Hydro pumped storage consumption", "Battery
 * Consumption"). Any other name is a source, so a new one is listed without a change here.
 */
export function isGeneration(name: string): boolean {
  return !NOT_GENERATION.test(name) && !/consumption/i.test(name);
}

/**
 * The mix of one zone, or null when the source did not answer for it, lists no generation, or no
 * time in the window reaches `MIN_COVERAGE`. A source with no figure at the time taken is not
 * listed. `from` is the start of the window.
 */
export function generationOf(
  zone: string,
  results: readonly SourceResult[],
  from: number,
  now: number,
): GenerationMix | null {
  for (const feed of publicPowerFeeds(zone, results)) {
    const mix = mixOf(zone, feed.body, feed.id, from, now);
    if (mix !== null) return mix;
  }
  return null;
}

function mixOf(
  zone: string,
  body: unknown,
  id: string,
  from: number,
  now: number,
): GenerationMix | null {
  const series = figures(body, zone, from, now, isGeneration);
  const weight = series.map(([, v]) => Math.max(0, v.get(Math.max(...v.keys())) as number));
  const all = weight.reduce((s, w) => s + w, 0);
  const covered = (t: number): number =>
    series.reduce((s, [, v], i) => s + (v.has(t) ? (weight[i] as number) : 0), 0);
  const times = [...new Set(series.flatMap(([, v]) => [...v.keys()]))].sort((a, b) => b - a);
  const at = times.find((t) => covered(t) >= MIN_COVERAGE * all);
  if (at === undefined) return null;
  const fact = (value: number, certainty: Fact["certainty"]): Fact => ({
    value,
    unit: "megawatts",
    sourceId: [id],
    observedAt: at,
    retrievedAt: now,
    certainty,
  });
  const sources = series
    .filter(([, v]) => v.has(at))
    .map(([name, v]) => ({ name, power: fact(v.get(at) as number, "official") }))
    .sort((a, b) => b.power.value - a.power.value || (a.name < b.name ? -1 : 1));
  const sum = sources.reduce((s, x) => s + Math.max(0, x.power.value), 0);
  // The demand and the trade with the neighbours at that same time, where the publisher gives them.
  const beside = (name: RegExp): Fact | null => {
    const v = figures(body, zone, from, now, (n) => name.test(n))[0]?.[1].get(at);
    return v === undefined ? null : fact(v, "official");
  };
  // The sum is ours, so it is inferred; three decimals keep the noise of adding out of the file.
  const total = fact(Math.round(sum * 1000) / 1000, "inferred");
  return { sources, total, load: beside(LOAD), exchange: beside(EXCHANGE) };
}
