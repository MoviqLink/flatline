import type { StateFile } from "@flatline/catalog-types";
import { ecResponse } from "./energy-charts-reshape.ts";
import { energyChartsZones } from "./energy-charts-coverage.ts";
import type { ElectricityDetails, InstalledPower } from "./electricity-types.ts";
import { getJson, type FetchDeps } from "./http.ts";

const RTE = "https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/parc-prod-par-filiere";
const ENERGY_CHARTS = "https://api.energy-charts.info/v2/installed_power";
const WEEK = 7 * 86400;
const MW_PER_GW = 1000;

type Row = Readonly<Record<string, unknown>>;
const obj = (x: unknown): Row | null =>
  typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Row) : null;
const list = (x: unknown): Row[] =>
  Array.isArray(x)
    ? x.flatMap((item: unknown) => {
        const r = obj(item);
        return r === null ? [] : [r];
      })
    : [];
const number = (x: unknown): number | null =>
  typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null;

function yearEnd(time: unknown): number {
  const match = typeof time === "string" ? /^([1-9]\d{3})(?:-|$)/.exec(time) : null;
  return match === null ? Infinity : Date.UTC(Number(match[1]) + 1, 0, 1) / 1000 - 1;
}

const RTE_TYPES = {
  parc_nucleaire: "Nuclear",
  parc_thermique_fossile: "Fossil thermal",
  parc_hydraulique: "Hydro",
  parc_solaire: "Solar",
  parc_eolien: "Wind",
  parc_bioenergie: "Bioenergy",
};

function power(id: string, value: number, observedAt: number, retrievedAt: number) {
  return {
    value,
    observedAt,
    retrievedAt,
    sourceId: [id],
    certainty: "official" as const,
    unit: "megawatts" as const,
  };
}

async function rteInstalled(deps: FetchDeps, now: number): Promise<InstalledPower | undefined> {
  const [meta, data] = await Promise.all([
    getJson(deps, RTE),
    getJson(deps, RTE + "/records?order_by=annee%20desc&limit=1"),
  ]);
  if (!meta.ok || !data.ok) return;
  const modified = obj(obj(obj(meta.body)?.["metas"])?.["default"])?.["modified"];
  const updatedAt = typeof modified === "string" ? Date.parse(modified) / 1000 : NaN;
  const row = list(obj(data.body)?.["results"])[0];
  const at = yearEnd(row?.["annee"]);
  if (!Number.isFinite(updatedAt) || at > now) return;
  const sources = Object.entries(RTE_TYPES).flatMap(([field, name]) => {
    const value = number(row?.[field]);
    return value === null ? [] : [{ name, power: power("rte", value, at, now) }];
  });
  return sources.length === 0 ? undefined : { sources, updatedAt };
}

async function ecInstalled(
  deps: FetchDeps,
  zone: string,
  now: number,
): Promise<InstalledPower | undefined> {
  const code = zone === "GB" ? "uk" : zone.toLowerCase();
  const got = await getJson(deps, ENERGY_CHARTS + `?country=${code}&time_step=yearly`);
  if (!got.ok) return;
  const response = ecResponse(got.body, "installed_power", code);
  const retrieved = obj(response?.["attributes"])?.["last_update_unix_seconds"];
  const updatedAt = typeof retrieved === "string" ? number(Number(retrieved)) : number(retrieved);
  const rows = list(response?.["data"]).reverse();
  const sources = list(response?.["series"]).flatMap((series) => {
    const [id, name, unit] = [series["id"], series["name"], series["unit"]];
    if (typeof id !== "string" || typeof name !== "string" || /planned/.test(id) || unit !== "GW")
      return [];
    for (const row of rows) {
      const t = yearEnd(row["timestamp"]);
      const v = number(obj(row["values"])?.[id]);
      if (t <= now && v !== null)
        return [{ name, power: power("energy-charts", v * MW_PER_GW, t, now) }];
    }
    return [];
  });
  if (sources.length === 0) return;
  const scope = zone === "GB" ? ("united-kingdom" as const) : undefined;
  return {
    sources,
    ...(updatedAt === null ? {} : { updatedAt }),
    ...(scope === undefined ? {} : { scope }),
  };
}

export async function collectInstalled(
  deps: FetchDeps,
  zones: readonly string[],
  now: number,
  previous: StateFile | null,
): Promise<Record<string, InstalledPower>> {
  const cached: Record<string, InstalledPower> = {};
  for (const z of zones) {
    const p = (previous?.grid[z] as { details?: ElectricityDetails } | undefined)?.details
      ?.installed;
    if (p?.sources?.[0] !== undefined) cached[z] = p;
  }
  const due = (z: string): boolean => (cached[z]?.sources[0]?.power.retrievedAt ?? 0) + WEEK < now;
  const ec = [...new Set(["ES", "GB", ...energyChartsZones(zones)])].filter(
    (z) => z !== "FR" && zones.includes(z),
  );
  // One Energy-Charts capacity lookup each reading. Rotate so a missing dataset never
  // prevents the other countries from being refreshed. The annual figures are cacheable.
  const next = ec[Math.floor(now / 900) % ec.length];
  const [rte, charts] = await Promise.all([
    zones.includes("FR") && due("FR") ? rteInstalled(deps, now) : undefined,
    next !== undefined && due(next) ? ecInstalled(deps, next, now) : undefined,
  ]);
  if (rte !== undefined) cached["FR"] = rte;
  if (next !== undefined && charts !== undefined) cached[next] = charts;
  return cached;
}
