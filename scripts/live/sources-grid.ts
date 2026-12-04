// Independent national electricity and synchronous-area frequency coverage.
import { Collector } from "./http.ts";
import type { FetchDeps, SourceResult } from "./http.ts";
import type { LiveWindow } from "./fetch-window.ts";
import { madridWallClock, reshapeRee } from "./ree-reshape.ts";
import { LIVE_EVENT } from "./to-build-input.ts";
import {
  energyChartsFrequencyZones,
  energyChartsZones,
  powerApiPath,
  scheduledPowerZones,
} from "./energy-charts-coverage.ts";
import { reshapePublicPower } from "./energy-charts-reshape.ts";
import { ENERGY_HISTORY_SECONDS } from "./electricity-window.ts";

export const ENERGY_CHARTS_PAUSE_MS = 30_000;
const NATIONAL_REQUEST_TIMEOUT_MS = 5_000;

const minutes = (epoch: number): string => new Date(epoch * 1000).toISOString().slice(0, 16);

export async function fetchEnergyCharts(
  deps: FetchDeps,
  zones: readonly string[] | Promise<readonly string[]>,
  window: LiveWindow,
  frequencyZones: readonly string[],
  rotate = false,
): Promise<SourceResult> {
  const c = new Collector("energy-charts");
  const start = window.end - ENERGY_HISTORY_SECONDS;
  const base = "https://api.energy-charts.info";
  const dir = `fixtures/energy-charts/${LIVE_EVENT}`;
  const frequency =
    energyChartsFrequencyZones(frequencyZones).length === 0
      ? Promise.resolve()
      : c.take(
          deps,
          `${base}/frequency?region=DE-Freiburg&start=${minutes(window.start)}&end=${minutes(window.end)}`,
          `${dir}/frequency.json`,
          "frequency",
        );
  const all = await zones;
  const national = rotate ? scheduledPowerZones(all, window.end) : energyChartsZones(all);
  const bounded = { ...deps, timeoutMs: Math.min(deps.timeoutMs, NATIONAL_REQUEST_TIMEOUT_MS) };
  let first = true;
  for (const cc of national) {
    if (!first) await deps.pause(ENERGY_CHARTS_PAUSE_MS);
    first = false;
    const country = cc.toLowerCase();
    await c.take(
      bounded,
      `${base}${powerApiPath(cc)}?country=${country}&start=${String(start)}&end=${String(window.end)}`,
      `${dir}/public_power.${cc.toLowerCase()}.json`,
      cc,
      { absentStatuses: [400, 404], reshape: (body) => reshapePublicPower(body, country) },
    );
  }
  await frequency;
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
