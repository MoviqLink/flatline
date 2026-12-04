import type { Fact } from "@flatline/catalog-types";
import { frequencyOf } from "./electricity-frequency.ts";
import { ENERGY_HISTORY_SECONDS } from "./electricity-window.ts";
import type { ElectricityDetails, ElectricityFact } from "./electricity-types.ts";
import { BIN_SECONDS } from "./fetch-window.ts";
import type { SourceResult } from "./http.ts";
import type { PublicPower } from "./operator-reshape.ts";
import { EXCHANGE, LOAD, figures, powerCadence, publicPowerFeeds } from "./public-power.ts";
import type { RteContext } from "./rte-context.ts";

function powerFact(value: number, at: number, id: string, now: number): Fact {
  return {
    value,
    unit: "megawatts",
    sourceId: [id],
    observedAt: at,
    retrievedAt: now,
    certainty: "official",
  };
}

type Draft = { -readonly [K in keyof ElectricityDetails]?: ElectricityDetails[K] | undefined };

function rteDetails(body: unknown, now: number, until: number): Draft {
  const list = (body as Partial<PublicPower> | null)?.rteContext;
  if (list === undefined) return {};
  const latest = (
    key: Exclude<keyof RteContext, "at">,
    unit: ElectricityFact["unit"],
    estimated = false,
  ) => {
    const row = [...list].reverse().find((r) => r.at <= until && r[key] !== null);
    const value = row?.[key];
    return value == null || row === undefined
      ? undefined
      : {
          ...powerFact(value, row.at, "rte", now),
          unit,
          certainty: estimated ? ("inferred" as const) : ("official" as const),
        };
  };
  return {
    forecast: latest("forecast", "megawatts"),
    deviation: latest("deviation", "megawatts", true),
    carbon: latest("carbon", "grams CO₂ per kilowatt-hour", true),
    batteryCharge: latest("batteryCharge", "megawatts"),
    batteryDischarge: latest("batteryDischarge", "megawatts"),
    balance: latest("balance", "megawatts", true),
  };
}

function integrate(
  points: ReadonlyMap<number, number>,
  cadence: number | null,
  since: number,
  until: number,
  now: number,
  id: string,
): ElectricityDetails["energy"] {
  const times = [...points.keys()].sort((a, b) => a - b);
  if (cadence === null || ![300, 900, 1800, 3600].includes(cadence) || id === "elexon") return;
  const step = cadence;
  let [seconds, sum, end] = [0, 0, since];
  for (const t of times) {
    const duration = Math.min(t + step, until) - Math.max(t, since);
    const mw = points.get(t);
    if (duration <= 0 || mw === undefined || mw < 0 || t < end) continue;
    seconds += duration;
    sum += mw * (duration / 3600);
    end = Math.min(t + step, until);
  }
  if (seconds === 0) return;
  const fact = powerFact(sum, end, id, now);
  return {
    used: { ...fact, unit: "megawatt-hours", certainty: "inferred" },
    covered: { ...fact, value: seconds, unit: "seconds", certainty: "inferred" },
    since,
  };
}

export function electricityOf(
  zone: string,
  results: readonly SourceResult[],
  now: number,
  hasDemand: boolean,
): ElectricityDetails | undefined {
  const until = Math.floor(now / BIN_SECONDS) * BIN_SECONDS;
  const since = until - ENERGY_HISTORY_SECONDS;
  const recent = (points: ReadonlyMap<number, number> | undefined, id: string) => {
    const t = Math.max(...(points?.keys() ?? []));
    const value = points?.get(t);
    return value !== undefined ? powerFact(value, t, id, now) : undefined;
  };
  const out: Draft = {
    frequency: frequencyOf(zone, results, until, now),
  };
  for (const { id, body } of publicPowerFeeds(zone, results)) {
    const load = figures(body, zone, since - 3600, until, (name) => LOAD.test(name))[0]?.[1];
    const exchange = figures(body, zone, since, until, (name) => EXCHANGE.test(name))[0]?.[1];
    const cadence = id === "rte" ? 900 : powerCadence(body);
    out.exchange ??= recent(exchange, id);
    if (!hasDemand) out.demand ??= recent(load, id);
    if (load !== undefined) out.energy ??= integrate(load, cadence, since, until, now, id);
    if (id === "rte") Object.assign(out, rteDetails(body, now, until));
  }
  const available = Object.entries(out).filter(([, fact]) => fact !== undefined);
  return available.length > 0 ? (Object.fromEntries(available) as ElectricityDetails) : undefined;
}
