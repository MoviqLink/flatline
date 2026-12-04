import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { Fact, GenerationMix, GenerationSource, StateFile } from "@flatline/catalog-types";

export type GridEntry = StateFile["grid"][string];
type Unit = "megawatts" | "hertz" | "seconds" | "megawatt-hours" | "grams CO₂ per kilowatt-hour";
export type DetailFact = Omit<Fact, "unit"> & { readonly unit: Unit };
type Row = Readonly<Record<string, unknown>>;

export const LIVE_METRICS = [
  ["demand", "Last published demand", "megawatts"],
  ["exchange", "Net exchange", "megawatts"],
  ["frequency", "Continental Europe grid frequency", "hertz"],
  ["forecast", "Demand forecast for this interval", "megawatts"],
  ["deviation", "Actual demand minus forecast", "megawatts"],
  ["carbon", "Estimated emissions from generation", "grams CO₂ per kilowatt-hour"],
  ["batteryCharge", "Battery charging", "megawatts"],
  ["batteryDischarge", "Battery discharging", "megawatts"],
  ["balance", "Grid balance difference", "megawatts"],
] as const;

const sources = new Set(WITNESS_REGISTRY.map(({ id }) => String(id)));
const certainty = new Set(["official", "measured", "inferred", "reference"]);
const number = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const timestamp = (x: unknown): x is number => number(x) && x >= 0 && x < 253_402_300_800;
const object = (x: unknown): Row | null =>
  typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Row) : null;

function asFact(x: unknown, unit: Unit): DetailFact | null {
  const f = object(x);
  if (
    f === null ||
    f["unit"] !== unit ||
    !number(f["value"]) ||
    !timestamp(f["observedAt"]) ||
    !timestamp(f["retrievedAt"]) ||
    f["observedAt"] > f["retrievedAt"] ||
    typeof f["certainty"] !== "string" ||
    !certainty.has(f["certainty"]) ||
    !Array.isArray(f["sourceId"]) ||
    f["sourceId"].length === 0 ||
    !f["sourceId"].every((id: unknown) => typeof id === "string" && sources.has(id))
  )
    return null;
  return f as unknown as DetailFact;
}

function powerSources(x: unknown): GenerationSource[] {
  return Array.isArray(x)
    ? x.flatMap((item: unknown) => {
        const row = object(item);
        const name = row?.["name"];
        const power = asFact(row?.["power"], "megawatts");
        return typeof name === "string" && name.trim() !== "" && power !== null
          ? [{ name, power: { ...power, unit: "megawatts" as const } }]
          : [];
      })
    : [];
}

export function gridGeneration(grid: GridEntry): GenerationMix | null | undefined {
  if (grid.operatorFeed) return grid.generation;
  const raw = object(grid)?.["generation"];
  const mix = object(raw);
  if (mix === null) return undefined;
  const total = asFact(mix["total"], "megawatts");
  const sources = powerSources(mix["sources"]);
  if (total === null || !Array.isArray(mix["sources"]) || sources.length !== mix["sources"].length)
    return undefined;
  const alongside = (key: string) => {
    const f = asFact(mix[key], "megawatts");
    return f === null ? null : { ...f, unit: "megawatts" as const };
  };
  return {
    total: { ...total, unit: "megawatts" },
    sources,
    load: alongside("load"),
    exchange: alongside("exchange"),
  };
}

export function gridDetails(grid: GridEntry) {
  const d = object(object(grid)?.["details"]);
  const mix = gridGeneration(grid);
  const metrics = LIVE_METRICS.flatMap(([key, label, unit]) => {
    const raw = d?.[key] ?? (key === "exchange" ? mix?.exchange : undefined);
    const fact = asFact(raw, unit);
    if (fact === null) return [];
    const source = fact.sourceId[0];
    const labelOf =
      key === "exchange"
        ? source === "energy-charts"
          ? "Net commercial exchange"
          : "Net physical exchange"
        : key === "frequency" && source === "elexon"
          ? "Great Britain grid frequency"
          : label;
    return [{ key, label: labelOf, fact }];
  });
  const e = object(d?.["energy"]);
  const used = asFact(e?.["used"], "megawatt-hours");
  const covered = asFact(e?.["covered"], "seconds");
  const since = e?.["since"];
  const energy =
    used !== null &&
    covered !== null &&
    timestamp(since) &&
    used.value >= 0 &&
    covered.value > 0 &&
    covered.value <= 172800 &&
    since <= used.observedAt
      ? { used, covered, since }
      : null;
  const i = object(d?.["installed"]);
  const updatedAt = i?.["updatedAt"];
  return {
    metrics,
    energy,
    installed: powerSources(i?.["sources"]),
    wholeUk: i?.["scope"] === "united-kingdom",
    updatedAt: timestamp(updatedAt) ? updatedAt : null,
  };
}

export function isOlder(
  fact: Pick<DetailFact, "sourceId" | "observedAt" | "retrievedAt">,
  now: number,
): boolean {
  const limit = WITNESS_REGISTRY.find((e) => e.id === fact.sourceId[0])?.maxAgeSeconds;
  return limit !== undefined && Math.max(now, fact.retrievedAt) - fact.observedAt > limit;
}
