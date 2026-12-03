// Grid witnesses: energy-charts (generation and load per country, and the frequency of the
// continental area) and Red Eléctrica (Spain). Endpoints as written in docs/SOURCES.md. Only the
// countries of the continental area that the energy-charts frequency series serves are asked,
// because the registry knows no other coverage; the rate limit is two requests a minute.
import { WITNESS_REGISTRY } from "@flatline/adapters";
import { Collector } from "./http.ts";
import type { FetchDeps, SourceResult } from "./http.ts";
import type { LiveWindow } from "./fetch-window.ts";
import { madridWallClock, reshapeRee } from "./ree-reshape.ts";
import { LIVE_EVENT } from "./to-build-input.ts";

export const ENERGY_CHARTS_PAUSE_MS = 30_000;

const minutes = (epoch: number): string => new Date(epoch * 1000).toISOString().slice(0, 16);

/** Countries the registry says energy-charts serves (its frequency series' zones). */
export function energyChartsZones(zones: readonly string[]): string[] {
  const served = WITNESS_REGISTRY.flatMap((e) => e.signals.flatMap((s) => s.servesZones ?? []));
  return zones.filter((z) => served.includes(z));
}

export async function fetchEnergyCharts(
  deps: FetchDeps,
  zones: readonly string[],
  window: LiveWindow,
): Promise<SourceResult> {
  const c = new Collector("energy-charts");
  const range = `start=${minutes(window.start)}&end=${minutes(window.end)}`;
  const base = "https://api.energy-charts.info";
  const dir = `fixtures/energy-charts/${LIVE_EVENT}`;
  let first = true;
  for (const cc of energyChartsZones(zones)) {
    if (!first) await deps.pause(ENERGY_CHARTS_PAUSE_MS);
    first = false;
    await c.take(
      deps,
      `${base}/public_power?country=${cc.toLowerCase()}&${range}`,
      `${dir}/public_power.${cc.toLowerCase()}.json`,
      cc,
      { absentStatuses: [400, 404] },
    );
  }
  if (!first) await deps.pause(ENERGY_CHARTS_PAUSE_MS);
  await c.take(
    deps,
    `${base}/frequency?region=DE-Freiburg&${range}`,
    `${dir}/frequency.json`,
    "frequency",
  );
  return c.result();
}

export async function fetchRee(
  deps: FetchDeps,
  zones: readonly string[],
  window: LiveWindow,
): Promise<SourceResult> {
  const c = new Collector("ree");
  if (!zones.includes("ES")) return c.result();
  const q = `start_date=${madridWallClock(window.start)}&end_date=${madridWallClock(window.end)}&time_trunc=hour`;
  const url = `https://apidatos.ree.es/es/datos/demanda/demanda-tiempo-real?${q}`;
  await c.take(deps, url, `fixtures/ree/${LIVE_EVENT}/demand.json`, "ES demand", {
    reshape: reshapeRee,
  });
  return c.result();
}
