// The answers of two operators, reshaped to the `public_power` shape a grid zone is read from:
// `unix_seconds`, a "Load" series and one series per source of generation, in megawatts. Pure.
// A time whose row is not complete is left out whole, so a row that the operator is still filling
// can never read as a fall.

import { rteContext } from "./rte-context.ts";
import type { RteContext } from "./rte-context.ts";
export interface PublicPower {
  /** Registry id of the operator the figures are read from. */
  readonly operator: string;
  readonly rteContext?: readonly RteContext[];
  readonly unix_seconds: number[];
  readonly production_types: { readonly name: string; readonly data: (number | null)[] }[];
}

/** The one zone each operator publishes for. */
export const OPERATOR_ZONE: Readonly<Record<string, string>> = { rte: "FR", elexon: "GB" };

const LOAD = "Load";
const TRADE = "Cross border electricity trading";
const PUMPED = "Hydro pumped storage";

/** Fields of ODRE `eco2mix-national-tr` a row must hold, and the name each is published under. */
export const RTE_FIELDS: readonly (readonly [string, string])[] = [
  ["consommation", LOAD],
  ["nucleaire", "Nuclear"],
  ["hydraulique", "Hydro"],
  ["eolien", "Wind"],
  ["solaire", "Solar"],
  ["gaz", "Fossil gas"],
  ["charbon", "Fossil hard coal"],
  ["fioul", "Fossil oil"],
  ["bioenergies", "Bioenergy"],
  ["pompage", `${PUMPED} consumption`],
  ["ech_physiques", TRADE],
];
/** Fields a row may lack: batteries, a source while they discharge and a consumer while they charge. */
export const RTE_OPTIONAL: readonly (readonly [string, string])[] = [
  ["destockage_batterie", "Battery storage"],
  ["stockage_batterie", "Battery storage consumption"],
];

/** Fuel types of Elexon, and the name each is published under here. An unknown one keeps its
 * own code; every interconnector ("INT…") is trade across a border. */
export const ELEXON_FUELS: Readonly<Record<string, string>> = {
  BIOMASS: "Biomass",
  CCGT: "Fossil gas",
  OCGT: "Fossil gas",
  COAL: "Fossil hard coal",
  NPSHYD: "Hydro",
  NUCLEAR: "Nuclear",
  OIL: "Fossil oil",
  OTHER: "Others",
  WIND: "Wind",
};

type Row = Map<string, number>;
type Record_ = Readonly<Record<string, unknown>>;

/** A figure as a source writes it: a number, or its digits in a string. */
function mw(x: unknown): number | null {
  const n = typeof x === "number" ? x : typeof x === "string" && x.trim() !== "" ? Number(x) : NaN;
  return Number.isFinite(n) ? n : null;
}

function epoch(x: unknown): number | null {
  const t = typeof x === "string" ? Date.parse(x) : NaN;
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
}

const records = (x: unknown): Record_[] =>
  Array.isArray(x) ? x.filter((r): r is Record_ => typeof r === "object" && r !== null) : [];

function shape(operator: string, rows: ReadonlyMap<number, Row>): PublicPower {
  const times = [...rows.keys()].sort((a, b) => a - b);
  const names = [...new Set([...rows.values()].flatMap((r) => [...r.keys()]))];
  const series = names.map((name) => ({
    name,
    data: times.map((t) => rows.get(t)?.get(name) ?? null),
  }));
  return { operator, unix_seconds: times, production_types: series };
}

/** France. A row counts when every field of `RTE_FIELDS` holds a figure. */
export function reshapeRte(body: unknown): PublicPower {
  const rows = new Map<number, Row>();
  const context = new Map<number, RteContext>();
  const generation = RTE_FIELDS.slice(1, -2).map(([field]) => field);
  for (const r of records((body as { results?: unknown } | null)?.results)) {
    const t = epoch(r["date_heure"]);
    if (t === null) continue;
    context.set(t, rteContext(r, t, generation, mw));
    const row: Row = new Map();
    for (const [field, name] of RTE_FIELDS) {
      const v = mw(r[field]);
      if (v !== null) row.set(name, v);
    }
    if (row.size < RTE_FIELDS.length) continue;
    for (const [field, name] of RTE_OPTIONAL) {
      const value = mw(r[field]);
      if (value !== null) row.set(name, value);
    }
    rows.set(t, row);
  }
  return { ...shape("rte", rows), rteContext: [...context.values()].sort((a, b) => a.at - b.at) };
}

/**
 * Great Britain, from two answers: generation by fuel type and the demand, both every five
 * minutes. A time counts when it has a demand figure, a figure for as many fuel types as the
 * fullest row of the answer, and one fuel type of its own above zero: while Elexon publishes no
 * generation, its rows hold zero for every plant of the island and only the interconnectors
 * (seen on 3 December 2026, 10:45 to 12:30 UTC), which is a gap and not a fall. Pumped storage
 * is a source while it generates and a consumer while it pumps.
 */
export function reshapeElexon(mix: unknown, demand: unknown): PublicPower {
  const load = new Map<number, number>();
  for (const d of records((demand as { data?: unknown } | null)?.data)) {
    const [t, v] = [epoch(d["startTime"]), mw(d["demand"])];
    if (t !== null && v !== null) load.set(t, v);
  }
  const rows = new Map<number, Row>();
  const list = records(mix).map((m) => ({ t: epoch(m["startTime"]), parts: records(m["data"]) }));
  const full = Math.max(0, ...list.map((m) => m.parts.length));
  for (const { t, parts } of list) {
    const demandAt = t === null ? undefined : load.get(t);
    if (t === null || demandAt === undefined || full === 0 || parts.length < full) continue;
    const row: Row = new Map([[LOAD, demandAt]]);
    const add = (name: string, v: number): Row => row.set(name, (row.get(name) ?? 0) + v);
    let [whole, own] = [true, false];
    for (const p of parts) {
      const [fuel, v] = [p["fuelType"], mw(p["generation"])];
      if (typeof fuel === "string" && !fuel.startsWith("INT") && v !== null && v > 0) own = true;
      if (typeof fuel !== "string" || v === null) whole = false;
      else if (fuel === "PS")
        add(PUMPED, Math.max(0, v)).set(`${PUMPED} consumption`, Math.min(0, v));
      else add(fuel.startsWith("INT") ? TRADE : (ELEXON_FUELS[fuel] ?? fuel), v);
    }
    if (whole && own) rows.set(t, row);
  }
  return shape("elexon", rows);
}

/** The operator a body of the `public_power` shape was read from, or null: energy-charts names none. */
export function operatorOf(body: unknown): { id: string; updatedAt: number } | null {
  const b = body as Partial<PublicPower> | null;
  const last = Array.isArray(b?.unix_seconds) ? b.unix_seconds.at(-1) : undefined;
  if (typeof b?.operator !== "string" || OPERATOR_ZONE[b.operator] === undefined) return null;
  return typeof last === "number" ? { id: b.operator, updatedAt: last } : null;
}
